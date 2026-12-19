#include "scene.hpp"

#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <fstream>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace sde {

namespace {

// Minimal JSON reader (objects, arrays, numbers, strings, true/false/null):
// enough for scene files written by the ANIMADOME page.
struct Json {
    enum class Type { kNull, kBool, kNumber, kString, kArray, kObject };
    Type type = Type::kNull;
    bool b = false;
    double num = 0.0;
    std::string str;
    std::vector<Json> arr;
    std::map<std::string, Json> obj;

    const Json* get(const std::string& key) const {
        auto it = obj.find(key);
        return it == obj.end() ? nullptr : &it->second;
    }
};

class Parser {
public:
    explicit Parser(const std::string& text) : s_(text) {}

    Json parse() {
        Json v = value();
        ws();
        if (i_ != s_.size()) fail("unexpected text after the end");
        return v;
    }

private:
    const std::string& s_;
    size_t i_ = 0;

    [[noreturn]] void fail(const std::string& what) const {
        size_t line = 1;
        for (size_t k = 0; k < i_ && k < s_.size(); ++k)
            if (s_[k] == '\n') ++line;
        throw std::runtime_error("scene JSON, line " + std::to_string(line) +
                                 ": " + what);
    }
    void ws() {
        while (i_ < s_.size() && std::isspace(static_cast<unsigned char>(s_[i_])))
            ++i_;
    }
    bool eat(char c) {
        ws();
        if (i_ < s_.size() && s_[i_] == c) { ++i_; return true; }
        return false;
    }
    void expect(char c) {
        if (!eat(c)) fail(std::string("expected '") + c + "'");
    }
    static void put_utf8(std::string& out, unsigned cp) {
        if (cp < 0x80) out += static_cast<char>(cp);
        else if (cp < 0x800) {
            out += static_cast<char>(0xC0 | (cp >> 6));
            out += static_cast<char>(0x80 | (cp & 0x3F));
        } else {
            out += static_cast<char>(0xE0 | (cp >> 12));
            out += static_cast<char>(0x80 | ((cp >> 6) & 0x3F));
            out += static_cast<char>(0x80 | (cp & 0x3F));
        }
    }
    std::string string_lit() {
        expect('"');
        std::string out;
        while (i_ < s_.size() && s_[i_] != '"') {
            char c = s_[i_++];
            if (c != '\\') { out += c; continue; }
            if (i_ >= s_.size()) break;
            char e = s_[i_++];
            switch (e) {
                case 'n': out += '\n'; break;
                case 't': out += '\t'; break;
                case 'r': out += '\r'; break;
                case 'b': out += '\b'; break;
                case 'f': out += '\f'; break;
                case 'u': {
                    if (i_ + 4 > s_.size()) fail("bad \\u escape");
                    unsigned cp = static_cast<unsigned>(
                        std::strtoul(s_.substr(i_, 4).c_str(), nullptr, 16));
                    i_ += 4;
                    put_utf8(out, cp);
                    break;
                }
                default: out += e; break;  // \" \\ \/
            }
        }
        if (i_ >= s_.size()) fail("unterminated string");
        ++i_;
        return out;
    }
    Json value() {
        ws();
        if (i_ >= s_.size()) fail("unexpected end of file");
        Json v;
        char c = s_[i_];
        if (c == '{') {
            ++i_;
            v.type = Json::Type::kObject;
            if (eat('}')) return v;
            do {
                ws();
                std::string key = string_lit();
                expect(':');
                v.obj[key] = value();
            } while (eat(','));
            expect('}');
        } else if (c == '[') {
            ++i_;
            v.type = Json::Type::kArray;
            if (eat(']')) return v;
            do { v.arr.push_back(value()); } while (eat(','));
            expect(']');
        } else if (c == '"') {
            v.type = Json::Type::kString;
            v.str = string_lit();
        } else if (s_.compare(i_, 4, "true") == 0) {
            i_ += 4; v.type = Json::Type::kBool; v.b = true;
        } else if (s_.compare(i_, 5, "false") == 0) {
            i_ += 5; v.type = Json::Type::kBool;
        } else if (s_.compare(i_, 4, "null") == 0) {
            i_ += 4;
        } else {
            const char* start = s_.c_str() + i_;
            char* end = nullptr;
            v.num = std::strtod(start, &end);
            if (end == start) fail("unexpected character");
            i_ += static_cast<size_t>(end - start);
            v.type = Json::Type::kNumber;
        }
        return v;
    }
};

double number(const Json& v, const std::string& what) {
    if (v.type != Json::Type::kNumber) throw std::runtime_error(what + " must be a number");
    return v.num;
}

std::optional<double> opt_number(const Json& o, const std::string& key,
                                 const std::string& ctx) {
    const Json* v = o.get(key);
    if (v == nullptr || v->type == Json::Type::kNull) return std::nullopt;
    return number(*v, ctx + "\"" + key + "\"");
}

Keyframe keyframe(const Json& v, const std::string& ctx) {
    Keyframe k;
    if (v.type == Json::Type::kArray) {
        if (v.arr.size() < 2) throw std::runtime_error(ctx + "a keyframe needs [t, az, el]");
        k.t = number(v.arr[0], ctx + "t");
        k.az = number(v.arr[1], ctx + "az");
        if (v.arr.size() > 2) k.el = number(v.arr[2], ctx + "el");
        if (v.arr.size() > 3) k.width = number(v.arr[3], ctx + "width");
        if (v.arr.size() > 4) k.sym = number(v.arr[4], ctx + "sym");
        if (v.arr.size() > 5) k.vol = number(v.arr[5], ctx + "vol");
    } else if (v.type == Json::Type::kObject) {
        k.t = opt_number(v, "t", ctx).value_or(0.0);
        k.az = opt_number(v, "az", ctx).value_or(0.0);
        k.el = opt_number(v, "el", ctx).value_or(0.0);
        k.width = opt_number(v, "width", ctx).value_or(-1.0);
        k.sym = opt_number(v, "sym", ctx).value_or(0.0);
        k.vol = opt_number(v, "vol", ctx).value_or(-1.0);
    } else {
        throw std::runtime_error(ctx + "a keyframe must be [t, az, el] or {t, az, el}");
    }
    return k;
}

}  // namespace

Scene load_scene(const std::filesystem::path& file) {
    std::ifstream in(file, std::ios::binary);
    if (!in) throw std::runtime_error("could not open scene file " + file.string());
    std::stringstream ss;
    ss << in.rdbuf();
    std::string text = ss.str();
    if (text.size() >= 3 && static_cast<unsigned char>(text[0]) == 0xEF &&
        static_cast<unsigned char>(text[1]) == 0xBB &&
        static_cast<unsigned char>(text[2]) == 0xBF)
        text.erase(0, 3);  // UTF-8 BOM

    const Json root = Parser(text).parse();
    if (root.type != Json::Type::kObject)
        throw std::runtime_error("scene JSON: the top level must be an object");

    Scene scene;
    if (auto o = opt_number(root, "order", "")) scene.order = static_cast<int>(*o);
    scene.spread = opt_number(root, "spread", "");
    scene.height = opt_number(root, "height", "");
    scene.front = opt_number(root, "front", "");
    scene.gain = opt_number(root, "gain", "");
    if (const Json* m = root.get("mode")) {
        if (m->type != Json::Type::kString || (m->str != "front" && m->str != "around"))
            throw std::runtime_error("scene JSON: \"mode\" must be \"front\" or \"around\"");
        scene.mode = m->str;
    }

    const Json* tracks = root.get("tracks");
    if (tracks == nullptr || tracks->type != Json::Type::kArray || tracks->arr.empty())
        throw std::runtime_error("scene JSON: \"tracks\" must be a non-empty array");

    const std::filesystem::path base = file.parent_path();
    for (size_t n = 0; n < tracks->arr.size(); ++n) {
        const Json& t = tracks->arr[n];
        const std::string ctx = "track " + std::to_string(n + 1) + ": ";
        if (t.type != Json::Type::kObject)
            throw std::runtime_error(ctx + "must be an object");
        const Json* f = t.get("file");
        if (f == nullptr || f->type != Json::Type::kString || f->str.empty())
            throw std::runtime_error(ctx + "\"file\" is missing");

        Track tr;
        // JSON strings are UTF-8.
        std::filesystem::path p = std::filesystem::u8path(f->str);
        tr.file = p.is_absolute() ? p : base / p;
        tr.gain = opt_number(t, "gain", ctx).value_or(1.0);
        tr.width = opt_number(t, "width", ctx).value_or(0.0);
        tr.spread = opt_number(t, "spread", ctx);
        tr.height = opt_number(t, "height", ctx);

        if (const Json* path = t.get("path")) {
            if (path->type != Json::Type::kArray || path->arr.empty())
                throw std::runtime_error(ctx + "\"path\" must be a non-empty array");
            for (const Json& k : path->arr) tr.path.push_back(keyframe(k, ctx));
            std::stable_sort(tr.path.begin(), tr.path.end(),
                             [](const Keyframe& a, const Keyframe& b) { return a.t < b.t; });
        } else if (t.get("az") != nullptr || t.get("el") != nullptr) {
            Keyframe k;
            k.az = opt_number(t, "az", ctx).value_or(0.0);
            k.el = opt_number(t, "el", ctx).value_or(0.0);
            tr.path.push_back(k);
        }
        scene.tracks.push_back(tr);
    }
    return scene;
}

Keyframe position_at(const std::vector<Keyframe>& path, double t) {
    if (path.size() == 1 || t <= path.front().t) {
        Keyframe k = path.front();
        k.t = t;
        return k;
    }
    if (t >= path.back().t) {
        Keyframe k = path.back();
        k.t = t;
        return k;
    }
    auto hi = std::upper_bound(path.begin(), path.end(), t,
                               [](double v, const Keyframe& k) { return v < k.t; });
    auto lo = hi - 1;
    const double span = hi->t - lo->t;
    const double a = span > 0.0 ? (t - lo->t) / span : 1.0;
    Keyframe k;
    k.t = t;
    k.az = lo->az + a * (hi->az - lo->az);
    k.el = lo->el + a * (hi->el - lo->el);
    k.width = (lo->width < 0.0 || hi->width < 0.0) ? lo->width : lo->width + a * (hi->width - lo->width);
    k.sym = lo->sym + a * (hi->sym - lo->sym);
    k.vol = (lo->vol < 0.0 || hi->vol < 0.0) ? lo->vol : lo->vol + a * (hi->vol - lo->vol);
    return k;
}

}  // namespace sde
