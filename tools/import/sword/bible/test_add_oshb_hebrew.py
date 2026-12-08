#!/usr/bin/env python3
"""Tests for add-oshb-hebrew.py. Run: python3 -m unittest test_add_oshb_hebrew -v"""
import importlib.util
import os
import sqlite3
import tempfile
import unittest
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('oshb', os.path.join(HERE, 'add-oshb-hebrew.py'))
oshb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(oshb)

NS = 'xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace"'


def verse(xml_body, ref='Gen.1.1'):
    return oshb.read_wlc_verse(ET.fromstring('<verse %s osisID="%s">%s</verse>' % (NS, ref, xml_body)))


class Parsing(unittest.TestCase):
    def test_lemma_numbers(self):
        self.assertEqual(oshb.lemma_numbers('c/d/776'), [776])
        self.assertEqual(oshb.lemma_numbers('1254 a'), [1254])
        self.assertEqual(oshb.lemma_numbers('1008+'), [1008])
        self.assertEqual(oshb.lemma_numbers('l'), [])

    def test_surface_drops_slashes_and_accents_keeps_points(self):
        self.assertEqual(oshb.surface('בְּ/רֵאשִׁ֖ית'), 'בְּרֵאשִׁית')
        self.assertEqual(oshb.surface('הָ/אָֽרֶץ'), 'הָאָֽרֶץ')  # meteg stays

    def test_compound_names_are_joined(self):
        toks = verse('<w lemma="1008+">בֵּ֥ית</w><seg type="x-maqqef">־</seg><w lemma="410">אֵ֖ל</w>')
        self.assertEqual(len(toks), 1)
        self.assertEqual(toks[0][1].text, 'בֵּית־אֵל')
        self.assertEqual(toks[0][1].numbers, {1008, 410})
        toks = verse('<w lemma="5872+">עֵ֥ין</w><w lemma="5872">גֶּ֖דִי</w>')
        self.assertEqual(toks[0][1].text, 'עֵין גֶּדִי')

    def test_ketiv_qere_is_one_slot_with_both_numbers(self):
        toks = verse('<w type="x-ketiv" lemma="3474">הושר</w><note type="variant"><catchWord>x</catchWord>'
                     '<rdg type="x-qere"><w lemma="3475">הַיְשַׁ֖ר</w></rdg></note>')
        self.assertEqual(len(toks), 1)
        self.assertEqual(toks[0][1].text, 'הַיְשַׁר')
        self.assertEqual(toks[0][1].numbers, {3474, 3475})

    def test_ketiv_maqqef_qere(self):
        toks = verse('<w type="x-ketiv" lemma="1931">הוא</w><seg type="x-maqqef">־</seg><note type="variant">'
                     '<rdg type="x-qere"><w lemma="1931">הִיא</w></rdg></note>')
        self.assertEqual([t[1].text for t in toks], ['הִיא'])

    def test_note_tokens(self):
        toks = verse('<note>KJV:Ps.3.1</note><w lemma="3068">יְהוָה</w>')
        self.assertEqual(toks[0], ('note', 'Ps.3.1'))


class Pools(unittest.TestCase):
    def test_note_splits_and_title_and_map(self):
        S = oshb.Slot
        wlc = {
            'Ps.3.1': [('slot', S('title', [4210]))],
            'Ps.3.2': [('note', 'Ps.3.1'), ('slot', S('a', [3068]))],
            'Ps.51.1': [('slot', S('t1', [1]))],
            'Ps.51.2': [('slot', S('t2', [2]))],
            'Ps.51.3': [('note', 'Ps.51.1'), ('slot', S('v', [3]))],
            'Ps.23.1': [('slot', S('t', [4210])), ('note', 'Ps.23.1'), ('slot', S('b', [7462]))],
            'Mal.3.19': [('note', 'Mal.4.1'), ('slot', S('m', [3588]))],
            'Gen.32.1': [('slot', S('g', [1]))],
            'Isa.63.19': [('slot', S('x', [1])), ('note', 'Isa.64.1'), ('slot', S('y', [2]))],
        }
        pools, titles = oshb.build_pools(wlc, {'Gen.32.1': 'Gen.31.55'})
        self.assertEqual([s.text for s in pools['Ps.3.1']], ['a'])
        self.assertEqual(titles, ['Ps.3.1', 'Ps.51.1', 'Ps.51.2'])
        self.assertEqual([s.text for s in pools['Ps.51.1']], ['v'])
        self.assertEqual([s.text for s in pools['Mal.4.1']], ['m'])
        self.assertEqual([s.text for s in pools['Gen.31.55']], ['g'])
        self.assertEqual([s.text for s in pools['Isa.63.19']], ['x'])
        self.assertEqual([s.text for s in pools['Isa.64.1']], ['y'])


class Align(unittest.TestCase):
    S = oshb.Slot

    def test_repeated_number_uses_order(self):
        slots = [self.S('a', [853]), self.S('b', [8064]), self.S('c', [853]), self.S('d', [776])]
        self.assertEqual(oshb.align([853, 853, 776], slots), [0, 2, 3])

    def test_fewer_rows_than_words_prefers_relative_position(self):
        slots = [self.S('x', [559]), self.S('y', [559]), self.S('z', [559])]
        self.assertEqual(oshb.align([559], slots), [1])  # the middle one: the closest relative position
        self.assertEqual(oshb.align([1, 559], [self.S('p', [1]), self.S('q', [559]), self.S('r', [559])]), [0, 2])

    def test_duplicate_row_range_gives_primary_row_the_word(self):
        self.assertEqual(oshb.align([7725, 7725], [self.S('w', [7725])]), [0, None])

    def test_unknown_number_stays_empty_and_no_word_twice(self):
        res = oshb.align([1, 2, 1], [self.S('a', [1])])
        self.assertEqual(res, [0, None, None])

    def test_equivalent_number(self):
        res = oshb.align([582], [self.S('אֲנָשִׁים', [376])])
        self.assertEqual(res, [0])
        self.assertEqual(oshb.align([4714], [self.S('x', [4713])]), [None])  # not an accepted equivalence

    def test_empty(self):
        self.assertEqual(oshb.align([1], []), [None])


class EndToEnd(unittest.TestCase):
    def test_fill_writes_only_ot_rows(self):
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(d + '/wlc')
            for b in oshb.BOOKS:
                body = '<verse osisID="Gen.1.1"><w lemma="b/7225">בְּ/רֵאשִׁ֖ית</w></verse>' if b == 'Gen' else ''
                open('%s/wlc/%s.xml' % (d, b), 'w', encoding='utf-8').write(
                    '<osis %s><osisText><div>%s</div></osisText></osis>' % (NS, body))
            open(d + '/wlc/VerseMap.xml', 'w').write(
                '<verseMap xmlns="http://www.APTBibleTools.com/namespace"></verseMap>')
            db = sqlite3.connect(':memory:')
            db.executescript('CREATE TABLE interlinear_word (interlinear_id INTEGER PRIMARY KEY, verse_id INT, '
                             'word_position_start INT, word_position_end INT, strongs_number TEXT, original_word TEXT);')
            db.executemany('INSERT INTO interlinear_word VALUES (?,?,?,?,?,?)',
                           [(1, 1001001, 0, 2, 'H07225', 'stale'), (2, 43003016, 0, 0, 'G3056', 'λόγος')])
            stats = oshb.fill(db, d + '/wlc')
            self.assertEqual(stats['matched'], 1)
            got = dict(db.execute('SELECT interlinear_id, original_word FROM interlinear_word'))
            self.assertEqual(got, {1: 'בְּרֵאשִׁית', 2: 'λόγος'})


if __name__ == '__main__':
    unittest.main()
