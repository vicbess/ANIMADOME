// Command-line encoder. Original tool by Benoit Maillet (BimBim134/ambisonic);
// ANIMADOME additions: elevation over the dome hemisphere, front orientation,
// per-track scenes (fixed position or trajectory), 24-bit output and lossless
// WavPack (.wv) through ffmpeg.

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#else
#include <cstdlib>
#endif

#include "audio.hpp"
#include "encoder.hpp"
#include "guide.hpp"
#include "scene.hpp"
#include "spherical_harmonics.hpp"

namespace fs = std::filesystem;

namespace
{

    constexpr int kChunkSize = 512;
    constexpr double kPi = 3.14159265358979323846;
    constexpr double kDeg = kPi / 180.0;
    constexpr double kPcm24Ceil = 1.0 - 1.0 / 8388608.0;
    // The dome matrix is normalised so that a centred mono signal gives W = 1
    // (true SN3D). 0.45 gives about the level of Benoit's original default
    // (--gain 0.1 on his un-normalised matrix).
    constexpr double kDefaultGain = 0.45;
    constexpr double kDefaultHeight = 60.0; // degrees
    constexpr int kDefaultOrder = 2;

    struct Settings
    {
        int order = kDefaultOrder;
        double spread = sde::kDefaultSpread;
        double height = kDefaultHeight; // degrees
        double front = 0.0;             // degrees, ambiX (positive = left)
        bool around = false;            // stereo spread all around, no front
        double gain = kDefaultGain;
        std::string format = "wv"; // "wv" or "wav"
        std::string ffmpeg = "ffmpeg";
        int chunk_size = kChunkSize;
        std::string guide;     // visual guide (.js) written while encoding
        bool no_audio = false; // guide only, no ambisonic file
        bool progress = false; // "PROGRESS 0.42" lines for the page
    };

    struct Report
    {
        fs::path out_path;
        bool overwrote = false;
        double preclip_peak = 0.0;
        uint64_t clipped_samples = 0;
        uint64_t frames = 0;
        uint32_t sample_rate = 0;
        int channels = 0;
        double gain = 0.0;
    };

    // ANIMADOME "around" mode: no front. The centre of the stereo image (mid)
    // is spread evenly over the whole ring, the left / right difference (side)
    // keeps left on one side and right on the other, so front and back are
    // exactly alike. Probe gain = mid + sin(azimuth) * side.
    std::vector<double> around_matrix(int order, double height, double front)
    {
        const int C = (order + 1) * (order + 1);
        const int n_az = 24;
        const int n_el = height == 0.0 ? 1 : 7;
        const double pi = 3.14159265358979323846;
        std::vector<double> m(static_cast<size_t>(2 * C), 0.0);
        std::vector<double> row(static_cast<size_t>(C), 0.0);
        // each elevation ring weighs by its size (cos of the elevation)
        double ring_sum = 0.0;
        for (int k = 0; k < n_el; ++k)
        {
            ring_sum += std::cos(n_el == 1 ? 0.0 : height * k / (n_el - 1));
        }
        for (int i = 0; i < n_az; ++i)
        {
            const double a = 2.0 * pi * i / n_az;
            for (int k = 0; k < n_el; ++k)
            {
                const double el = n_el == 1 ? 0.0 : height * k / (n_el - 1);
                sde::sn3d_row_into(order, a + front, el, row.data());
                for (int c = 0; c < C; ++c)
                {
                    const double w = std::cos(el) / (ring_sum * n_az);
                    m[c] += row[c] * w;
                    m[C + c] += std::sin(a) * row[c] * w;
                }
            }
        }
        return m;
    }

    // ------------------------------------------------------------------ tracks

    // One input track, read in blocks and added into the ambisonic mix.
    class TrackEncoder
    {
    public:
        TrackEncoder(const sde::Track &track, const Settings &s)
            : track_(track), order_(s.order),
              channels_((s.order + 1) * (s.order + 1)), front_(s.front * kDeg)
        {
            if (!reader_.open(track.file))
            {
                throw std::runtime_error("could not open audio file " +
                                         track.file.string());
            }
            if (reader_.channels() != 1 && reader_.channels() != 2)
            {
                throw std::runtime_error(
                    track.file.filename().string() + ": expected mono or stereo, got " +
                    std::to_string(reader_.channels()) + " channels");
            }
            if (track.path.empty() && s.around)
            {
                matrix_ = around_matrix(order_, track.height.value_or(s.height) * kDeg, front_);
            }
            else if (track.path.empty())
            {
                // Not placed: Benoit's stereo -> sphere spread, raised over
                // the hemisphere and normalised so that W(mid) = 1.
                const double spread = track.spread.value_or(s.spread);
                const double height = track.height.value_or(s.height);
                matrix_.assign(static_cast<size_t>(2 * channels_), 0.0);
                sde::build_dome_matrix_into(order_, spread, height * kDeg, front_,
                                            matrix_.data());
                const double w = matrix_[0];
                for (double &m : matrix_)
                {
                    m /= w;
                }
            }
            in_.resize(static_cast<size_t>(s.chunk_size) * 2);
            want_guide_ = !s.guide.empty();
            if (want_guide_)
            {
                guide_.init(reader_.sample_rate());
            }
            gl0_.resize(channels_);
            gr0_.resize(channels_);
            gl1_.resize(channels_);
            gr1_.resize(channels_);
        }

        uint32_t sample_rate() const { return reader_.sample_rate(); }
        uint64_t total_frames() const { return reader_.total_frames(); }
        bool finished() const { return done_; }

        // Adds `frames` frames starting at frame `pos` into `mix`
        // (interleaved, channels_ per frame). Past the end, adds nothing.
        void add_block(double *mix, size_t frames, uint64_t pos)
        {
            if (done_)
            {
                return;
            }
            const uint32_t nch = reader_.channels();
            const uint64_t got = reader_.read_frames(in_.data(), frames);
            if (got < frames)
            {
                done_ = true;
            }
            if (got == 0)
            {
                return;
            }
            const double g = track_.gain;
            const size_t C = static_cast<size_t>(channels_);
            if (want_guide_)
            {
                for (size_t f = 0; f < got; ++f)
                {
                    const double l = in_[f * nch];
                    const double r = nch == 2 ? in_[f * nch + 1] : l;
                    guide_.add((l + r) / 2.0, (l - r) / 2.0);
                }
            }

            if (track_.path.empty())
            {
                const double *mg = matrix_.data();
                const double *sg = matrix_.data() + C;
                for (size_t f = 0; f < got; ++f)
                {
                    const double l = in_[f * nch];
                    const double r = nch == 2 ? in_[f * nch + 1] : l;
                    const double mid = g * (l + r) / 2.0;
                    const double side = g * (l - r) / 2.0;
                    double *dst = mix + f * C;
                    for (size_t c = 0; c < C; ++c)
                    {
                        dst[c] += mid * mg[c] + side * sg[c];
                    }
                }
                return;
            }

            // Placed source: gains at the start and at the end of the block,
            // interpolated per sample so trajectories move without zipper
            // noise. L and R sit `width` degrees apart around the position.
            const double sr = static_cast<double>(reader_.sample_rate());
            gains_at(static_cast<double>(pos) / sr, gl0_.data(), gr0_.data());
            gains_at(static_cast<double>(pos + got) / sr, gl1_.data(), gr1_.data());
            for (size_t f = 0; f < got; ++f)
            {
                const double a = static_cast<double>(f) / static_cast<double>(got);
                const double l = 0.5 * in_[f * nch];
                const double r = nch == 2 ? 0.5 * in_[f * nch + 1] : l;
                double *dst = mix + f * C;
                for (size_t c = 0; c < C; ++c)
                {
                    const double yl = gl0_[c] + a * (gl1_[c] - gl0_[c]);
                    const double yr = gr0_[c] + a * (gr1_[c] - gr0_[c]);
                    dst[c] += l * yl + r * yr;
                }
            }
        }

        const sde::GuideTrack &finish_guide(uint64_t frames)
        {
            guide_.finish(frames);
            return guide_;
        }
        const fs::path &file() const { return track_.file; }

    private:
        void gains_at(double t, double *gl, double *gr) const
        {
            const sde::Keyframe k = sde::position_at(track_.path, t);
            const double el = std::max(-90.0, std::min(90.0, k.el)) * kDeg;
            const double az = k.az * kDeg + front_;
            const double half = 0.5 * (k.width < 0.0 ? track_.width : k.width) * kDeg;
            sde::sn3d_row_into(order_, az + half, el, gl);
            sde::sn3d_row_into(order_, az - half, el, gr);
            // Symmetry: the source is shared with the point opposite through the
            // centre of the dome (sym 1), then with four points 90 degrees apart
            // (sym 2), same height. Amplitudes always sum to 1: W unchanged.
            const double s = std::max(0.0, std::min(2.0, k.sym));
            const size_t C = static_cast<size_t>(channels_);
            if (s > 0.0)
            {
                const double s1 = std::min(1.0, s), s2 = std::max(0.0, s - 1.0);
                const double w[4] = {s > 1.0 ? 0.5 - 0.25 * s2 : 1.0 - 0.5 * s1, 0.25 * s2,
                                     s > 1.0 ? 0.5 - 0.25 * s2 : 0.5 * s1, 0.25 * s2};
                tmp_.resize(C);
                for (size_t c = 0; c < C; ++c) { gl[c] *= w[0]; gr[c] *= w[0]; }
                for (int p = 1; p < 4; ++p)
                {
                    if (w[p] <= 0.0) continue;
                    sde::sn3d_row_into(order_, az + half + 0.5 * p * kPi, el, tmp_.data());
                    for (size_t c = 0; c < C; ++c) gl[c] += w[p] * tmp_[c];
                    sde::sn3d_row_into(order_, az - half + 0.5 * p * kPi, el, tmp_.data());
                    for (size_t c = 0; c < C; ++c) gr[c] += w[p] * tmp_[c];
                }
            }
            const double v = k.vol < 0.0 ? track_.gain : k.vol;
            for (size_t c = 0; c < C; ++c) { gl[c] *= v; gr[c] *= v; }
        }

        sde::Track track_;
        sde::AudioReader reader_;
        int order_;
        int channels_;
        double front_;
        bool done_ = false;
        std::vector<double> matrix_;
        std::vector<float> in_;
        std::vector<double> gl0_, gr0_, gl1_, gr1_;
        mutable std::vector<double> tmp_;
        bool want_guide_ = false;
        sde::GuideTrack guide_;
    };

    // ------------------------------------------------------------- output

    void quantize_pcm24(double x, uint8_t *out)
    {
        x = std::max(-1.0, std::min(kPcm24Ceil, x));
        long v = std::lround(x * 8388608.0);
        v = std::max(-8388608L, std::min(8388607L, v));
        const uint32_t u = static_cast<uint32_t>(v);
        out[0] = static_cast<uint8_t>(u & 0xFF);
        out[1] = static_cast<uint8_t>((u >> 8) & 0xFF);
        out[2] = static_cast<uint8_t>((u >> 16) & 0xFF);
    }

    // Runs ffmpeg to turn the 24-bit WAV into lossless WavPack.
    bool wav_to_wavpack(const std::string &ffmpeg, const fs::path &wav,
                        const fs::path &wv, std::string &error)
    {
#ifdef _WIN32
        auto quote = [](const std::wstring &a)
        { return L"\"" + a + L"\""; };
        const std::wstring exe = fs::u8path(ffmpeg).wstring();
        std::wstring cmd = quote(exe) +
                           L" -hide_banner -nostdin -loglevel error -y -i " +
                           quote(wav.wstring()) + L" -c:a wavpack " +
                           quote(wv.wstring());
        STARTUPINFOW si{};
        si.cb = sizeof(si);
        PROCESS_INFORMATION pi{};
        if (!CreateProcessW(nullptr, cmd.data(), nullptr, nullptr, FALSE, 0,
                            nullptr, nullptr, &si, &pi))
        {
            error = "could not start ffmpeg (is it installed and in PATH? "
                    "use --ffmpeg PATH or --format wav)";
            return false;
        }
        WaitForSingleObject(pi.hProcess, INFINITE);
        DWORD code = 1;
        GetExitCodeProcess(pi.hProcess, &code);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);
#else
        const std::string cmd = "\"" + ffmpeg +
                                "\" -hide_banner -nostdin -loglevel error -y -i \"" +
                                wav.string() + "\" -c:a wavpack \"" + wv.string() + "\"";
        const int code = std::system(cmd.c_str());
#endif
        if (code != 0)
        {
            error = "ffmpeg failed converting to WavPack (exit code " +
                    std::to_string(static_cast<long>(code)) + ")";
            return false;
        }
        return true;
    }

    std::string json_string(const std::string &s)
    {
        std::string o = "\"";
        for (char ch : s)
        {
            if (ch == '"' || ch == '\\')
            {
                o += '\\';
            }
            if (static_cast<unsigned char>(ch) >= 0x20)
            {
                o += ch;
            }
        }
        return o + "\"";
    }

    void write_guide(const Settings &s,
                     std::vector<std::unique_ptr<TrackEncoder>> &enc,
                     uint64_t frames, uint32_t sr)
    {
        const fs::path path(s.guide);
        if (!path.parent_path().empty())
        {
            fs::create_directories(path.parent_path());
        }
        std::ofstream out(path, std::ios::binary);
        if (!out)
        {
            throw std::runtime_error("could not write guide " + s.guide);
        }
        out << "window.AMBI_GUIDE={\"rate\":" << sde::kGuideRate
            << ",\"dur\":" << static_cast<double>(frames) / sr << ",\"tracks\":[";
        for (size_t i = 0; i < enc.size(); ++i)
        {
            const std::vector<int> &v = enc[i]->finish_guide(frames).values();
            out << (i ? "," : "") << "\n{\"file\":"
                << json_string(enc[i]->file().filename().u8string()) << ",\"v\":[";
            for (size_t k = 0; k < v.size(); ++k)
            {
                if (k)
                {
                    out << ',';
                }
                out << v[k];
            }
            out << "]}";
        }
        out << "]};\n";
    }

    // Encodes all tracks, sums them and writes `out_path`.
    Report encode_tracks(const std::vector<sde::Track> &tracks,
                         const fs::path &out_path, const Settings &s)
    {
        if (s.order < 0 || s.order > sde::kMaxAmbisonicOrder)
        {
            throw std::runtime_error("order must be between 0 and 7");
        }
        std::vector<std::unique_ptr<TrackEncoder>> enc;
        for (const auto &t : tracks)
        {
            enc.push_back(std::make_unique<TrackEncoder>(t, s));
        }
        const uint32_t sr = enc.front()->sample_rate();
        for (const auto &e : enc)
        {
            if (e->sample_rate() != sr)
            {
                throw std::runtime_error(
                    "all tracks must share one sample rate (" + std::to_string(sr) +
                    " Hz expected, got " + std::to_string(e->sample_rate()) + " Hz)");
            }
        }

        Report rep;
        rep.out_path = out_path;
        rep.sample_rate = sr;
        rep.gain = s.gain;
        rep.channels = (s.order + 1) * (s.order + 1);
        const size_t C = static_cast<size_t>(rep.channels);

        if (!out_path.parent_path().empty())
        {
            fs::create_directories(out_path.parent_path());
        }
        if (!s.no_audio && fs::exists(out_path))
        {
            rep.overwrote = true;
            fs::remove(out_path);
        }
        const bool to_wv = !s.no_audio && s.format == "wv";
        fs::path wav_path = out_path;
        if (to_wv)
        {
            wav_path += ".tmp.wav";
        }

        {
            sde::AudioWriter writer;
            // RF64 past the 4 GB limit of plain WAV (long mixes, 9 channels).
            uint64_t longest = 0;
            for (const auto &e : enc)
            {
                longest = std::max(longest, e->total_frames());
            }
            const bool big = longest == 0 || longest * C * 3 > 4000000000ull;
            if (!s.no_audio &&
                !writer.open(wav_path, static_cast<uint32_t>(C), sr, 24, big))
            {
                throw std::runtime_error("could not open output file " +
                                         wav_path.string());
            }
            const size_t chunk = static_cast<size_t>(s.chunk_size);
            std::vector<double> mix(chunk * C);
            std::vector<uint8_t> pcm(chunk * C * 3);
            uint64_t pos = 0;
            uint64_t total = 0;
            for (const auto &e : enc)
            {
                total = std::max(total, e->total_frames());
            }
            int last_percent = -1;
            while (true)
            {
                bool any = false;
                for (const auto &e : enc)
                {
                    any = any || !e->finished();
                }
                if (!any)
                {
                    break;
                }
                // Frames in this block: full chunk, or what is left of the
                // longest track (total_frames may be 0 if unknown).
                size_t frames = chunk;
                if (total > 0)
                {
                    if (pos >= total)
                    {
                        break;
                    }
                    frames = static_cast<size_t>(std::min<uint64_t>(chunk, total - pos));
                }
                std::fill(mix.begin(), mix.begin() + frames * C, 0.0);
                for (const auto &e : enc)
                {
                    e->add_block(mix.data(), frames, pos);
                }
                const size_t n = frames * C;
                for (size_t i = 0; i < n; ++i)
                {
                    const double v = mix[i] * s.gain;
                    const double a = std::fabs(v);
                    rep.preclip_peak = std::max(rep.preclip_peak, a);
                    if (a > 1.0)
                    {
                        ++rep.clipped_samples;
                    }
                    quantize_pcm24(v, &pcm[i * 3]);
                }
                if (!s.no_audio && !writer.write_frames(pcm.data(), frames))
                {
                    throw std::runtime_error("failed writing output");
                }
                pos += frames;
                if (s.progress && total > 0)
                {
                    const int percent = static_cast<int>(100 * pos / total);
                    if (percent != last_percent)
                    {
                        last_percent = percent;
                        std::cout << "PROGRESS " << percent / 100.0 << std::endl;
                    }
                }
            }
            rep.frames = pos;
            if (!s.guide.empty())
            {
                write_guide(s, enc, pos, sr);
            }
        }

        if (to_wv)
        {
            if (s.progress)
            {
                std::cout << "WAVPACK" << std::endl;
            }
            std::string err;
            const bool ok = wav_to_wavpack(s.ffmpeg, wav_path, out_path, err);
            std::error_code ec;
            fs::remove(wav_path, ec);
            if (!ok)
            {
                throw std::runtime_error(err);
            }
        }
        return rep;
    }

    void announce(const Report &r)
    {
        const std::string name = r.out_path.filename().string();
        if (r.overwrote)
        {
            std::cout << "overwriting " << r.out_path.string() << "\n";
        }
        std::cout << std::fixed << std::setprecision(2) << "Saved " << name << " ("
                  << r.channels << " channels, " << r.sample_rate << " Hz, "
                  << static_cast<double>(r.frames) / r.sample_rate << " s, peak "
                  << r.preclip_peak << ")\n";
        if (r.preclip_peak > 1.0)
        {
            std::cout << "warning: " << name << " clipped (" << r.clipped_samples
                      << " samples); try --gain "
                      << r.gain * (kPcm24Ceil / r.preclip_peak) << " or lower\n";
        }
        std::cout.flush();
    }

    // ------------------------------------------------------------- files

    std::string lower_copy(std::string s)
    {
        std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c)
                       { return static_cast<char>(std::tolower(c)); });
        return s;
    }

    bool has_audio_extension(const fs::path &p)
    {
        static const std::vector<std::string> exts = {".wav", ".flac", ".mp3"};
        const std::string ext = lower_copy(p.extension().string());
        return std::find(exts.begin(), exts.end(), ext) != exts.end();
    }

    std::vector<fs::path> find_audio_files(const fs::path &path)
    {
        std::vector<fs::path> result;
        std::error_code ec;
        if (fs::is_regular_file(path, ec))
        {
            if (has_audio_extension(path))
            {
                result.push_back(path);
            }
            return result;
        }
        if (fs::is_directory(path, ec))
        {
            // Deduplicate case-insensitively (Windows semantics) and sort by
            // the lowercased file name.
            std::vector<std::pair<std::string, fs::path>> found;
            for (const auto &entry : fs::directory_iterator(path, ec))
            {
                if (!entry.is_regular_file() || !has_audio_extension(entry.path()))
                {
                    continue;
                }
                found.emplace_back(lower_copy(entry.path().filename().string()),
                                   entry.path());
            }
            std::sort(found.begin(), found.end(), [](const auto &a, const auto &b)
                      { return a.first < b.first; });
            for (size_t i = 0; i < found.size(); ++i)
            {
                if (i == 0 || found[i].first != found[i - 1].first)
                {
                    result.push_back(found[i].second);
                }
            }
        }
        return result;
    }

    // ------------------------------------------------------------- CLI

    void print_usage(const char *prog)
    {
        std::cout
            << "usage: " << prog << " <input file or folder> [options]\n"
            << "       " << prog << " --scene scene.json [--out FILE] [options]\n\n"
            << "Encode audio into an ambiX (ACN/SN3D) ambisonic file for the dome.\n"
            << "Without --scene, each stereo file is encoded on its own.\n\n"
            << "options:\n"
            << "  -o, --order INT       ambisonic order (default 2 = 9 channels)\n"
            << "  -s, --spread FLOAT    stereo azimuth spread (default 1.5)\n"
            << "  -H, --height DEG      elevation reached by the stereo spread,\n"
            << "                        0 = horizon only (default 60)\n"
            << "  -f, --front DEG       rotate the field: where the dome's front is,\n"
            << "                        ambiX azimuth, positive = left (default 0)\n"
            << "  -g, --gain FLOAT      output gain (default 0.45)\n"
            << "      --format wv|wav   lossless WavPack via ffmpeg (default) or\n"
            << "                        24-bit WAV\n"
            << "      --ffmpeg PATH     ffmpeg executable (default: ffmpeg in PATH)\n"
            << "      --scene FILE      multi-track scene (JSON, see README-ANIMADOME)\n"
            << "      --out FILE        output file for --scene\n"
            << "      --mode NAME       front (default, spread) or around (no front)\n"
            << "      --guide FILE      also write the visual guide (.js)\n"
            << "      --no-audio        write the guide only\n"
            << "      --progress        print progress lines\n"
            << "      --outdir DIR      output folder (default OUT)\n"
            << "  -c, --chunk-size INT  block size in samples (default 512)\n"
            << "  -j, --jobs INT        worker threads for folders (0 = all cores)\n"
            << "      --dump-matrix     print the stereo encoder matrix and exit\n";
    }

    struct Args
    {
        std::string input;
        std::string scene;
        std::string out;
        std::string outdir = "OUT";
        int jobs = 0;
        bool dump_matrix = false;
        bool help = false;
        Settings s;
        // Which settings were given on the command line (they win over the
        // scene file).
        bool has_order = false, has_spread = false, has_height = false,
             has_front = false, has_gain = false, has_mode = false;
    };

    Args parse_args(int argc, char **argv)
    {
        Args a;
        std::vector<std::string> positional;
        for (int i = 1; i < argc; ++i)
        {
            const std::string arg = argv[i];
            auto next = [&](const char *name) -> std::string
            {
                if (i + 1 >= argc)
                {
                    throw std::runtime_error(std::string("missing value for ") + name);
                }
                return argv[++i];
            };
            if (arg == "-h" || arg == "--help")
                a.help = true;
            else if (arg == "-g" || arg == "--gain")
                a.s.gain = std::stod(next("--gain")), a.has_gain = true;
            else if (arg == "-o" || arg == "--order")
                a.s.order = std::stoi(next("--order")), a.has_order = true;
            else if (arg == "-s" || arg == "--spread")
                a.s.spread = std::stod(next("--spread")), a.has_spread = true;
            else if (arg == "-H" || arg == "--height")
                a.s.height = std::stod(next("--height")), a.has_height = true;
            else if (arg == "-f" || arg == "--front")
                a.s.front = std::stod(next("--front")), a.has_front = true;
            else if (arg == "--format")
            {
                a.s.format = lower_copy(next("--format"));
                if (a.s.format != "wv" && a.s.format != "wav")
                {
                    throw std::runtime_error("--format must be wv or wav");
                }
            }
            else if (arg == "--mode")
            {
                const std::string v = lower_copy(next("--mode"));
                if (v != "front" && v != "around")
                {
                    throw std::runtime_error("--mode must be front or around");
                }
                a.s.around = v == "around";
                a.has_mode = true;
            }
            else if (arg == "--guide")
                a.s.guide = next("--guide");
            else if (arg == "--no-audio")
                a.s.no_audio = true;
            else if (arg == "--progress")
                a.s.progress = true;
            else if (arg == "--ffmpeg")
                a.s.ffmpeg = next("--ffmpeg");
            else if (arg == "--scene")
                a.scene = next("--scene");
            else if (arg == "--out")
                a.out = next("--out");
            else if (arg == "--outdir")
                a.outdir = next("--outdir");
            else if (arg == "-c" || arg == "--chunk-size")
                a.s.chunk_size = std::max(1, std::stoi(next("--chunk-size")));
            else if (arg == "-j" || arg == "--jobs")
                a.jobs = std::stoi(next("--jobs"));
            else if (arg == "--dump-matrix")
                a.dump_matrix = true;
            else if (!arg.empty() && arg[0] == '-')
                throw std::runtime_error("unknown option: " + arg);
            else
                positional.push_back(arg);
        }
        if (!positional.empty())
        {
            a.input = positional.front();
        }
        return a;
    }

    void dump_matrix(const Settings &s)
    {
        const int C = (s.order + 1) * (s.order + 1);
        std::vector<double> m(static_cast<size_t>(2 * C));
        sde::build_dome_matrix_into(s.order, s.spread, s.height * kDeg,
                                    s.front * kDeg, m.data());
        const double w = m[0];
        std::cout << std::setprecision(17) << "order " << s.order << "\nchannels "
                  << C << "\n";
        for (double v : m)
        {
            std::cout << v / w << "\n";
        }
    }

    std::string ext_for(const Settings &s) { return s.format == "wv" ? ".wv" : ".wav"; }

    int run_scene(Args &a)
    {
        const sde::Scene scene = sde::load_scene(fs::path(a.scene));
        Settings s = a.s;
        if (!a.has_order && scene.order)
            s.order = *scene.order;
        if (!a.has_spread && scene.spread)
            s.spread = *scene.spread;
        if (!a.has_height && scene.height)
            s.height = *scene.height;
        if (!a.has_mode && scene.mode)
            s.around = *scene.mode == "around";
        if (!a.has_front && scene.front)
            s.front = *scene.front;
        if (!a.has_gain && scene.gain)
            s.gain = *scene.gain;
        const fs::path out =
            !a.out.empty() ? fs::path(a.out)
                           : fs::path(a.outdir) /
                                 (fs::path(a.scene).stem().string() + "-ambisonic" + ext_for(s));
        std::cout << "Encoding scene " << a.scene << " (" << scene.tracks.size()
                  << " track(s))...\n";
        const Report rep = encode_tracks(scene.tracks, out, s);
        if (s.no_audio)
        {
            std::cout << "Guide written (" << s.guide << ")\n";
            return 0;
        }
        announce(rep);
        return 0;
    }

    int run_files(const Args &a)
    {
        const std::vector<fs::path> files = find_audio_files(a.input);
        if (files.empty())
        {
            std::cout << "No audio files found in " << a.input << "\n";
            return 1;
        }
        unsigned int hw = std::thread::hardware_concurrency();
        int jobs = a.jobs > 0 ? a.jobs : static_cast<int>(hw == 0 ? 1 : hw);
        jobs = std::max(1, std::min(jobs, static_cast<int>(files.size())));

        std::atomic<size_t> next{0};
        std::atomic<int> failures{0};
        std::mutex io;
        auto worker = [&]()
        {
            while (true)
            {
                const size_t i = next.fetch_add(1);
                if (i >= files.size())
                {
                    break;
                }
                sde::Track t;
                t.file = files[i];
                const fs::path out = fs::path(a.outdir) /
                                     (files[i].stem().string() + "-ambisonic" + ext_for(a.s));
                try
                {
                    const Report r = encode_tracks({t}, out, a.s);
                    std::lock_guard<std::mutex> lock(io);
                    announce(r);
                }
                catch (const std::exception &e)
                {
                    ++failures;
                    std::lock_guard<std::mutex> lock(io);
                    std::cout << "Error processing " << files[i].string() << ": "
                              << e.what() << "\n";
                }
            }
        };
        std::cout << "Processing " << files.size() << " file(s) on " << jobs
                  << " worker(s)...\n";
        std::vector<std::thread> pool;
        for (int w = 0; w < jobs; ++w)
        {
            pool.emplace_back(worker);
        }
        for (auto &t : pool)
        {
            t.join();
        }
        return failures > 0 ? 1 : 0;
    }

} // namespace

int main(int argc, char **argv)
{
    Args a;
    try
    {
        a = parse_args(argc, argv);
    }
    catch (const std::exception &e)
    {
        std::cerr << "Error: " << e.what() << "\n";
        return 2;
    }
    if (a.help)
    {
        print_usage(argv[0]);
        return 0;
    }
    if (a.dump_matrix)
    {
        dump_matrix(a.s);
        return 0;
    }
    try
    {
        if (!a.scene.empty())
        {
            return run_scene(a);
        }
        if (a.input.empty())
        {
            std::cerr << "Error: no input given\n";
            print_usage(argv[0]);
            return 2;
        }
        return run_files(a);
    }
    catch (const std::exception &e)
    {
        std::cerr << "Error: " << e.what() << "\n";
        return 1;
    }
}
