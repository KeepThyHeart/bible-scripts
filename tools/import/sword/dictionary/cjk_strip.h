// Removes CJK runs from a UTF-8 definition and tidies what they leave behind.
// Used for Strong's Greek, whose CrossWire source carries Chinese glosses of
// the English grammar notes ("ek {ek} 或 母音前用 ex {ex} or ex"). Header-only
// so the test can include it without SWORD.
#pragma once
#include <string>

namespace CjkStrip {

inline bool isCjk(unsigned cp) {
    return (cp >= 0x3000 && cp <= 0x303F) || (cp >= 0x3400 && cp <= 0x4DBF) ||
           (cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0xFF00 && cp <= 0xFFEF);
}

inline std::string strip(const std::string& in) {
    // 1. Drop CJK code points (invalid bytes pass through unchanged).
    std::string s;
    s.reserve(in.size());
    for (size_t i = 0; i < in.size();) {
        unsigned char c = in[i];
        size_t n = c < 0x80 ? 1 : (c >> 5) == 6 ? 2 : (c >> 4) == 14 ? 3 : (c >> 3) == 30 ? 4 : 1;
        if (n == 1 || i + n > in.size()) { s += in[i++]; continue; }
        unsigned cp = n == 2 ? (c & 0x1F) : n == 3 ? (c & 0x0F) : (c & 0x07);
        bool ok = true;
        for (size_t k = 1; k < n; k++) {
            unsigned char d = in[i + k];
            if ((d & 0xC0) != 0x80) { ok = false; break; }
            cp = (cp << 6) | (d & 0x3F);
        }
        if (!ok) { s += in[i++]; continue; }
        if (!isCjk(cp)) s.append(in, i, n);
        i += n;
    }
    if (s.size() == in.size()) return in;  // nothing removed: leave untouched

    // 2. Tidy per line: collapse space runs, drop spaces before , ; . and
    //    doubled commas, trim line ends.
    std::string out, line;
    auto flush = [&]() {
        std::string t;
        for (char ch : line) {
            if (ch == ' ' && !t.empty() && t.back() == ' ') continue;
            if ((ch == ',' || ch == ';' || ch == '.') && !t.empty() && t.back() == ' ') t.pop_back();
            if (ch == ',' && !t.empty() && t.back() == ',') continue;
            t += ch;
        }
        size_t b = t.find_first_not_of(' '), e = t.find_last_not_of(' ');
        if (b != std::string::npos) out += t.substr(b, e - b + 1);
        line.clear();
    };
    for (char ch : s) {
        if (ch == '\n') { flush(); out += '\n'; } else line += ch;
    }
    flush();
    return out;
}

}  // namespace CjkStrip
