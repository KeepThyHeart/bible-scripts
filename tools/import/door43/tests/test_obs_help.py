import unittest

from door43lib import markdown_html, obs_help


class ObsHelpTest(unittest.TestCase):
    def test_headings_become_bold_lines(self):
        html = markdown_html.render(obs_help._prep('# phrase\n\nthe note\n\n# two\n\nmore'))
        self.assertNotIn('<h1', html)
        self.assertIn('phrase', html)
        self.assertEqual(html.count('<p>'), 4)

    def test_frame_links(self):
        md = obs_help._frame_links('see [1:11](01/11) and [x](http://a/b)')
        self.assertIn('(#obs-frame-01-11)', md)
        self.assertIn('(http://a/b)', md)

    def test_title(self):
        self.assertEqual(obs_help._title_of('# Creation\n\ntext'), 'Creation')


if __name__ == '__main__':
    unittest.main()
