#!/usr/bin/env node
'use strict';

/**
 * Builds the full translation prompt for one language: base.md with {LANGUAGE}
 * and {GLOSSARY} filled in from glossary/<lang>.md.
 *   node scripts/synthesis/prompts/render.js hi "Hindi" > prompt_hi.md
 */
const fs = require('fs');
const path = require('path');
const [lang, name] = process.argv.slice(2);
if (!lang || !name) { console.error('usage: render.js <lang> <LanguageName>'); process.exit(2); }
const base = fs.readFileSync(path.join(__dirname, 'base.md'), 'utf8');
const glossary = fs.readFileSync(path.join(__dirname, '..', 'glossary', `${lang}.md`), 'utf8');
process.stdout.write(base.split('{LANGUAGE}').join(name).replace('{GLOSSARY}', () => glossary));
