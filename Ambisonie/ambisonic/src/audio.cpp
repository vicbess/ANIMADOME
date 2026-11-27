// The implementation macros must be defined before the dr_libs headers are
// first included, otherwise their include guards suppress the implementation.
#define DR_WAV_IMPLEMENTATION
#define DR_FLAC_IMPLEMENTATION
#define DR_MP3_IMPLEMENTATION

#include "audio.hpp"

#include <algorithm>
#include <cctype>

// ANIMADOME: open files through std::filesystem::path so that accented paths
// (UTF-8 in the scene file) work on Windows (wide-char APIs).
#ifdef _WIN32
#define DRWAV_OPEN(w, p) drwav_init_file_w((w), (p).wstring().c_str(), nullptr)
#define DRWAV_OPEN_WRITE(w, p, f)     drwav_init_file_write_w((w), (p).wstring().c_str(), (f), nullptr)
#define DRFLAC_OPEN(p) drflac_open_file_w((p).wstring().c_str(), nullptr)
#define DRMP3_OPEN(m, p) drmp3_init_file_w((m), (p).wstring().c_str(), nullptr)
#else
#define DRWAV_OPEN(w, p) drwav_init_file((w), (p).string().c_str(), nullptr)
#define DRWAV_OPEN_WRITE(w, p, f)     drwav_init_file_write((w), (p).string().c_str(), (f), nullptr)
#define DRFLAC_OPEN(p) drflac_open_file((p).string().c_str(), nullptr)
#define DRMP3_OPEN(m, p) drmp3_init_file((m), (p).string().c_str(), nullptr)
#endif

namespace sde
{

    namespace
    {

        std::string lowercase_extension(const std::string &path)
        {
            const auto dot = path.find_last_of('.');
            if (dot == std::string::npos)
            {
                return {};
            }
            std::string ext = path.substr(dot);
            std::transform(ext.begin(), ext.end(), ext.begin(),
                           [](unsigned char c)
                           { return static_cast<char>(std::tolower(c)); });
            return ext;
        }

    } // namespace

    AudioReader::~AudioReader() { close(); }

    bool AudioReader::open(const std::filesystem::path &path)
    {
        close();
        const std::string ext = lowercase_extension(path.extension().string());

        if (ext == ".wav")
        {
            if (!DRWAV_OPEN(&wav_, path))
            {
                return false;
            }
            kind_ = Kind::kWav;
            channels_ = wav_.channels;
            sample_rate_ = wav_.sampleRate;
            total_frames_ = wav_.totalPCMFrameCount;
        }
        else if (ext == ".flac")
        {
            flac_ = DRFLAC_OPEN(path);
            if (flac_ == nullptr)
            {
                return false;
            }
            kind_ = Kind::kFlac;
            channels_ = flac_->channels;
            sample_rate_ = flac_->sampleRate;
            total_frames_ = flac_->totalPCMFrameCount;
        }
        else if (ext == ".mp3")
        {
            if (!DRMP3_OPEN(&mp3_, path))
            {
                return false;
            }
            mp3_open_ = true;
            kind_ = Kind::kMp3;
            channels_ = mp3_.channels;
            sample_rate_ = mp3_.sampleRate;
            total_frames_ = drmp3_get_pcm_frame_count(&mp3_);
        }
        else
        {
            return false;
        }
        return true;
    }

    void AudioReader::close()
    {
        switch (kind_)
        {
        case Kind::kWav:
            drwav_uninit(&wav_);
            break;
        case Kind::kFlac:
            if (flac_ != nullptr)
            {
                drflac_close(flac_);
                flac_ = nullptr;
            }
            break;
        case Kind::kMp3:
            if (mp3_open_)
            {
                drmp3_uninit(&mp3_);
                mp3_open_ = false;
            }
            break;
        case Kind::kNone:
            break;
        }
        kind_ = Kind::kNone;
        channels_ = 0;
        sample_rate_ = 0;
        total_frames_ = 0;
    }

    uint64_t AudioReader::read_frames(float *out, uint64_t frames)
    {
        switch (kind_)
        {
        case Kind::kWav:
            return drwav_read_pcm_frames_f32(&wav_, frames, out);
        case Kind::kFlac:
            return drflac_read_pcm_frames_f32(flac_, frames, out);
        case Kind::kMp3:
            return drmp3_read_pcm_frames_f32(&mp3_, frames, out);
        case Kind::kNone:
            return 0;
        }
        return 0;
    }

    AudioWriter::~AudioWriter() { close(); }

    bool AudioWriter::open(const std::filesystem::path &path, uint32_t channels,
                           uint32_t sample_rate, uint32_t bits_per_sample,
                           bool rf64)
    {
        close();
        drwav_data_format format{};
        format.container = rf64 ? drwav_container_rf64 : drwav_container_riff;
        format.format = DR_WAVE_FORMAT_PCM;
        format.channels = channels;
        format.sampleRate = sample_rate;
        format.bitsPerSample = bits_per_sample;
        if (!DRWAV_OPEN_WRITE(&wav_, path, &format))
        {
            return false;
        }
        open_ = true;
        return true;
    }

    bool AudioWriter::write_frames(const void *interleaved, uint64_t frames)
    {
        if (!open_)
        {
            return false;
        }
        return drwav_write_pcm_frames(&wav_, frames, interleaved) == frames;
    }

    void AudioWriter::close()
    {
        if (open_)
        {
            drwav_uninit(&wav_);
            open_ = false;
        }
    }

} // namespace sde
