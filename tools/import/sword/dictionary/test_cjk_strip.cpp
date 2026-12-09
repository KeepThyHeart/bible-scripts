#include "cjk_strip.h"
#include <cstdio>
static int fails = 0;
static void eq(const std::string& got, const std::string& want) {
    if (got != want) { std::printf("FAIL: got [%s] want [%s]\n", got.c_str(), want.c_str()); fails++; }
}
int main() {
    eq(CjkStrip::strip("ek {ek} \xE6\x88\x96 \xE6\xAF\x8D\xE9\x9F\xB3\xE5\x89\x8D\xE7\x94\xA8 ex {ex} or ex"), "ek {ek} ex {ex} or ex");
    eq(CjkStrip::strip("a \xEF\xBC\x8C\xE3\x80\x80\xE5\x9C\xA8\xE6\xAF\x8D\xE9\x9F\xB3\xE5\x89\x8D\xE7\x94\xA8 b"), "a b");
    eq(CjkStrip::strip("x \xE5\x92\x8C, y\nl2 \xE6\x88\x96\n"), "x, y\nl2\n");
    eq(CjkStrip::strip("plain  text  keeps  spacing"), "plain  text  keeps  spacing");
    eq(CjkStrip::strip("\xCE\xB1\xCE\xB3\xCE\xAC\xCF\x80\xCE\xB7"), "\xCE\xB1\xCE\xB3\xCE\xAC\xCF\x80\xCE\xB7");
    std::printf(fails ? "FAILED\n" : "ok\n");
    return fails;
}
