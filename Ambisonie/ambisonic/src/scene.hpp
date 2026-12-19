#pragma once

// ANIMADOME: description of a multi-track ambisonic scene, read from a small
// JSON file (see README-ANIMADOME.md for the format).

#include <filesystem>
#include <optional>
#include <string>
#include <vector>

namespace sde {

// One point of a spatialisation trajectory: at time `t` (seconds) the source
// is at azimuth `az` and elevation `el` (degrees, ambiX: az > 0 = left).
struct Keyframe {
    double t = 0.0;
    double az = 0.0;
    double el = 0.0;
    double width = -1.0;  // degrees between L and R at this key; < 0 = the track width
    double sym = 0.0;     // 0..1: towards az + 180 (same height); 1..2: towards four points, 90 degrees apart
    double vol = -1.0;    // linear volume at this key; < 0 = the track gain
};

struct Track {
    std::filesystem::path file;
    double gain = 1.0;  // linear, per track
    // Placed source: a fixed position (one keyframe) or a trajectory.
    // Empty = not placed: keeps the stereo -> sphere spread of the encoder.
    std::vector<Keyframe> path;
    double width = 0.0;  // degrees between L and R of a placed source
    // Optional per-track overrides for the stereo -> sphere spread.
    std::optional<double> spread;
    std::optional<double> height;
};

struct Scene {
    std::optional<int> order;
    std::optional<double> spread;
    std::optional<double> height;
    std::optional<double> front;
    std::optional<double> gain;
    std::optional<std::string> mode;  // "front" (Benoit) or "around"
    std::vector<Track> tracks;
};

// Reads a scene file. Relative track paths are resolved against the scene
// file's folder. Throws std::runtime_error with a readable message.
Scene load_scene(const std::filesystem::path& file);

// Position of a placed track at time t (linear interpolation, values held
// before the first and after the last keyframe; no azimuth wrap, so 0 -> 360
// is a full turn).
Keyframe position_at(const std::vector<Keyframe>& path, double t);

}  // namespace sde
