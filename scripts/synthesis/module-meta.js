'use strict';

/**
 * Everything a translated Commentary Synthesis module says about itself,
 * in ONE place (task 0260, thread 03: "keep the wording in one place").
 * The licence text is the English module's (CC BY-ND 4.0, Peter Rankin); the
 * human confirms the wording for translated modules.
 */

const LANGS = {
  hi: { code: 'hi', name: 'Hindi', abbr: 'SYNTHESIS-HI', bible: 'IRV-HI', rtl: 0 },
  es: { code: 'es', name: 'Spanish', abbr: 'SYNTHESIS-ES', bible: 'RV1909', rtl: 0 },
  'pt-BR': { code: 'pt', name: 'Brazilian Portuguese', abbr: 'SYNTHESIS-PT', bible: 'ALMEIDA1911', rtl: 0 },
  'zh-Hans': { code: 'zh', name: 'Simplified Chinese', abbr: 'SYNTHESIS-ZH', bible: 'CUV-S', rtl: 0 },
  ru: { code: 'ru', name: 'Russian', abbr: 'SYNTHESIS-RU', bible: 'RST', rtl: 0 },
};

/** Machine-translation notice, appended to description and copyright. */
function notice(lang, model) {
  return `Machine translation into ${LANGS[lang].name} of Commentary Synthesis (English v2.0) by ${model}; not reviewed by a native speaker.`;
}

function description(lang, model, englishDescription) {
  return `${englishDescription} ${notice(lang, model)}`;
}

function copyright(lang, model, englishCopyright) {
  return `${englishCopyright} ${notice(lang, model)}`;
}

function fullName(lang, titleT0) {
  return `${titleT0} (${LANGS[lang].name}, machine translation)`;
}

module.exports = { LANGS, notice, description, copyright, fullName };
