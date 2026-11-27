#pragma once

// ANIMADOME: light visual guide of where the sound is. For each track, 20
// times a second and in three bands (low / mid / high), keeps the mid / side
// statistics of the raw stereo signal. With the stereo -> sphere matrix those
// three numbers give the energy sent to any direction, so the page can draw it
// for any setting without reading the audio again:
//   T = mm + ss,  d = (ss - mm) / T,  c = ms / T
//   E(a) = T * ((1 - d) / 2 cos(a)^2 + (1 + d) / 2 sin(a)^2 + 2 c cos(a) sin(a))
//   left^2 = T (1 + 2c),  right^2 = T (1 - 2c)
// Stored as integers: level 0..99 (-60..0 dB), d * 50 and c * 100 (-50..50).

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace sde {

constexpr int kGuideRate = 20;  // values per second

class GuideTrack {
public:
    void init(double sample_rate) {
        sr_ = sample_rate;
        for (auto& ch : f_) {
            ch.rumble.set(true, 40.0, sr_);  // very low rumble is not shown
            ch.low.set(false, 200.0, sr_);
            ch.high.set(true, 2000.0, sr_);
        }
        next_ = boundary(1);
    }

    void add(double mid, double side) {
        const double x[2] = {f_[0].rumble.run(mid), f_[1].rumble.run(side)};
        double band[3][2];
        for (int i = 0; i < 2; ++i) {
            band[0][i] = f_[i].low.run(x[i]);
            band[2][i] = f_[i].high.run(x[i]);
            band[1][i] = x[i] - band[0][i] - band[2][i];
        }
        for (int b = 0; b < 3; ++b) {
            mm_[b] += band[b][0] * band[b][0];
            ss_[b] += band[b][1] * band[b][1];
            ms_[b] += band[b][0] * band[b][1];
        }
        ++count_;
        if (++pos_ >= next_) {
            flush();
        }
    }

    // Pads with silence up to `frames` total samples and closes the last hop.
    void finish(uint64_t frames) {
        while (pos_ < frames) {
            add(0.0, 0.0);
        }
        if (count_ > 0) {
            flush();
        }
    }

    const std::vector<int>& values() const { return v_; }

private:
    // Second-order Butterworth low or high pass.
    struct Biquad {
        double b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
        void set(bool high, double hz, double sr) {
            const double w = 2.0 * 3.14159265358979323846 * hz / sr;
            const double cw = std::cos(w), al = std::sin(w) / std::sqrt(2.0);
            const double a0 = 1.0 + al;
            const double k = high ? (1.0 + cw) : (1.0 - cw);
            b0 = k / 2.0 / a0;
            b1 = (high ? -k : k) / a0;
            b2 = b0;
            a1 = -2.0 * cw / a0;
            a2 = (1.0 - al) / a0;
        }
        double run(double x) {
            const double y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }
    };
    struct Filters {
        Biquad rumble, low, high;
    };

    uint64_t boundary(uint64_t hop) const {
        return static_cast<uint64_t>(std::llround(hop * sr_ / kGuideRate));
    }

    void flush() {
        for (int b = 0; b < 3; ++b) {
            const double t = mm_[b] + ss_[b];
            int lvl = 0, d = 0, c = 0;
            if (t > 1e-12) {
                const double db = 10.0 * std::log10(t / count_);
                lvl = static_cast<int>(std::lround((db + 60.0) * 99.0 / 60.0));
                lvl = std::max(0, std::min(99, lvl));
                if (lvl > 0) {
                    d = static_cast<int>(std::lround(50.0 * (ss_[b] - mm_[b]) / t));
                    c = static_cast<int>(std::lround(100.0 * ms_[b] / t));
                }
            }
            v_.push_back(lvl);
            v_.push_back(d);
            v_.push_back(c);
            mm_[b] = ss_[b] = ms_[b] = 0.0;
        }
        count_ = 0;
        next_ = boundary(++hop_ + 1);
    }

    double sr_ = 48000.0;
    Filters f_[2];
    double mm_[3] = {0, 0, 0}, ss_[3] = {0, 0, 0}, ms_[3] = {0, 0, 0};
    uint64_t pos_ = 0, next_ = 0, hop_ = 0, count_ = 0;
    std::vector<int> v_;
};

}  // namespace sde
