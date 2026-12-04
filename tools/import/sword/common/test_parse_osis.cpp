// Unit tests for parseOsisVerse / buildFormattingJson: poetry lines, Selah and
// stray-tag clean-up. Build and run with `make test`.
#include "sword_common.h"

#include <iostream>
#include <string>

static int failures = 0;

static void expectEq(const std::string& what, const std::string& got, const std::string& want) {
    if (got != want) {
        std::cerr << "FAIL " << what << "\n  got:  " << got << "\n  want: " << want << std::endl;
        failures++;
    }
}

static std::string fmt(const std::string& osis, std::string* text = nullptr) {
    const SwordCommon::OsisVerseResult r = SwordCommon::parseOsisVerse(osis);
    if (text) *text = r.text;
    return SwordCommon::buildFormattingJson(r);
}

int main() {
    std::string text;

    // Prose has no block at all.
    expectEq("prose", fmt("In the beginning God created.", &text), "");

    // Plain <lg>/<l> poetry: lines cover every word and carry their level.
    expectEq("two lines",
        fmt("<lg><l level=\"1\">The LORD is my shepherd;</l><l level=\"2\">I shall not want.</l></lg>", &text),
        "{\"v\":1,\"block\":{\"lines\":[{\"level\":1,\"start\":0,\"end\":4},{\"level\":2,\"start\":5,\"end\":8}]}}");
    expectEq("two lines text", text, "The LORD is my shepherd; I shall not want.");

    // Milestone-style lines (eBible): sID opens, eID closes.
    expectEq("milestone lines",
        fmt("<lg sID=\"a\"/><l level=\"1\" sID=\"b\"/>Blessed is the man<l level=\"1\" eID=\"b\"/>"
            "<l level=\"2\" sID=\"c\"/>who walks not<l level=\"2\" eID=\"c\"/><lg eID=\"a\"/>"),
        "{\"v\":1,\"block\":{\"lines\":[{\"level\":1,\"start\":0,\"end\":3},{\"level\":2,\"start\":4,\"end\":6}]}}");

    // A verse whose only line marker is the end milestone of a line that began
    // in the previous verse is that line's continuation.
    expectEq("continuation of a line",
        fmt("by the rod of his wrath. <l eID=\"x\" level=\"1\"/>"),
        "{\"v\":1,\"block\":{\"lines\":[{\"level\":1,\"start\":0,\"end\":5}]}}");

    // Selah inside a line is a musical_direction span, not a block flag.
    expectEq("selah seg",
        fmt("<l level=\"1\">There is no help for him in God. <seg type=\"x-selah\">Selah</seg></l>"),
        "{\"v\":1,\"block\":{\"lines\":[{\"level\":1,\"start\":0,\"end\":8}]},"
        "\"spans\":[{\"type\":\"musical_direction\",\"start\":8,\"end\":8}]}");

    // An <l type="selah"> line is the direction and nothing else.
    expectEq("selah line",
        fmt("<l level=\"1\">Rise up, O LORD.</l><l level=\"1\" type=\"selah\">Selah</l>"),
        "{\"v\":1,\"block\":{\"lines\":[{\"level\":1,\"start\":0,\"end\":3},{\"level\":1,\"start\":4,\"end\":4}]},"
        "\"spans\":[{\"type\":\"musical_direction\",\"start\":4,\"end\":4}]}");

    // Never a poetry_level or selah key.
    expectEq("no legacy keys",
        std::to_string(fmt("<l level=\"3\">x y</l>").find("poetry_level") == std::string::npos), "1");

    // Tag-shaped debris from escaped text is removed; offsets stay consistent.
    fmt("a b&lt;WAHb&gt;c <w lemma=\"strong:H1\">d</w>", &text);
    expectEq("stray tag removed", text, "a bc d");
    // Verse text never holds '<' or '>': a stray escaped bracket loses only the
    // bracket (libsword's fallback), the words around it stay.
    fmt("1 &lt; 2 and 3 &gt; 2", &text);
    expectEq("comparison words kept", text, "1 2 and 3 2");

    // Glosses: English keeps the clean-text words an element covers; text
    // without spaces (Chinese) gets each element's own text, while offsets
    // stay whitespace-word offsets.
    {
        const SwordCommon::OsisVerseResult en = SwordCommon::parseOsisVerse(
            "<w lemma=\"strong:G2316\">God,</w> <w lemma=\"strong:G25\">loved</w>");
        expectEq("english gloss", en.interlinear.size() == 2 ? en.interlinear[0].gloss + "|" + en.interlinear[1].gloss : "?",
                 "God,|loved");
        const SwordCommon::OsisVerseResult zh = SwordCommon::parseOsisVerse(
            "\xE3\x80\x8C<w lemma=\"strong:G1063\"></w>\xE3\x80\x80<w lemma=\"strong:G2316\">\xE7\xA5\x9E</w>"
            "<w lemma=\"strong:G25\">\xE7\x88\xB1</w><w lemma=\"strong:G2889\">\xE4\xB8\x96\xE4\xBA\xBA</w>\xEF\xBC\x8C");
        std::string glosses;
        for (const auto& w : zh.interlinear) glosses += w.gloss + "@" + std::to_string(w.startWord) + "-" + std::to_string(w.endWord) + " ";
        expectEq("chinese glosses", glosses,
                 "\xE3\x80\x8C@0-0 \xE7\xA5\x9E@1-1 \xE7\x88\xB1@1-1 \xE4\xB8\x96\xE4\xBA\xBA@1-1 ");
    }

    // Tense-voice-mood codes in lemma= become morphology; FHL 9000+ codes are dropped.
    {
        const SwordCommon::OsisVerseResult r = SwordCommon::parseOsisVerse(
            "<w lemma=\"strong:H01254 strong:H8804 strong:H0853\">created</w> <w lemma=\"strong:H09001 strong:H0776\">earth</w>");
        std::string got;
        for (const auto& w : r.interlinear) got += w.allStrongs + "/" + w.morphology + " ";
        expectEq("tvm and fhl codes", got, "H01254 H0853/TH8804 H0776/ ");
    }

    if (failures == 0) std::cout << "all parseOsisVerse tests passed" << std::endl;
    return failures == 0 ? 0 : 1;
}
