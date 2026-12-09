'use strict';
// Writes locales/<lang>.json. Hindi book names come from the app's hi.json (task 0261); the others are the
// Reina-Valera, Almeida, CUV and Synodal long names (draft: wave 1 locale files in the Bible repo are the authority).
const fs = require('fs');
const path = require('path');

const L = {
  es: 'Génesis|Éxodo|Levítico|Números|Deuteronomio|Josué|Jueces|Rut|1 Samuel|2 Samuel|1 Reyes|2 Reyes|1 Crónicas|2 Crónicas|Esdras|Nehemías|Ester|Job|Salmos|Proverbios|Eclesiastés|Cantares|Isaías|Jeremías|Lamentaciones|Ezequiel|Daniel|Oseas|Joel|Amós|Abdías|Jonás|Miqueas|Nahúm|Habacuc|Sofonías|Hageo|Zacarías|Malaquías|Mateo|Marcos|Lucas|Juan|Hechos|Romanos|1 Corintios|2 Corintios|Gálatas|Efesios|Filipenses|Colosenses|1 Tesalonicenses|2 Tesalonicenses|1 Timoteo|2 Timoteo|Tito|Filemón|Hebreos|Santiago|1 Pedro|2 Pedro|1 Juan|2 Juan|3 Juan|Judas|Apocalipsis',
  pt: 'Gênesis|Êxodo|Levítico|Números|Deuteronômio|Josué|Juízes|Rute|1 Samuel|2 Samuel|1 Reis|2 Reis|1 Crônicas|2 Crônicas|Esdras|Neemias|Ester|Jó|Salmos|Provérbios|Eclesiastes|Cantares de Salomão|Isaías|Jeremias|Lamentações|Ezequiel|Daniel|Oseias|Joel|Amós|Obadias|Jonas|Miqueias|Naum|Habacuque|Sofonias|Ageu|Zacarias|Malaquias|Mateus|Marcos|Lucas|João|Atos|Romanos|1 Coríntios|2 Coríntios|Gálatas|Efésios|Filipenses|Colossenses|1 Tessalonicenses|2 Tessalonicenses|1 Timóteo|2 Timóteo|Tito|Filemom|Hebreus|Tiago|1 Pedro|2 Pedro|1 João|2 João|3 João|Judas|Apocalipse',
  zh: '创世记|出埃及记|利未记|民数记|申命记|约书亚记|士师记|路得记|撒母耳记上|撒母耳记下|列王纪上|列王纪下|历代志上|历代志下|以斯拉记|尼希米记|以斯帖记|约伯记|诗篇|箴言|传道书|雅歌|以赛亚书|耶利米书|耶利米哀歌|以西结书|但以理书|何西阿书|约珥书|阿摩司书|俄巴底亚书|约拿书|弥迦书|那鸿书|哈巴谷书|西番雅书|哈该书|撒迦利亚书|玛拉基书|马太福音|马可福音|路加福音|约翰福音|使徒行传|罗马书|哥林多前书|哥林多后书|加拉太书|以弗所书|腓立比书|歌罗西书|帖撒罗尼迦前书|帖撒罗尼迦后书|提摩太前书|提摩太后书|提多书|腓利门书|希伯来书|雅各书|彼得前书|彼得后书|约翰一书|约翰二书|约翰三书|犹大书|启示录',
  ru: 'Бытие|Исход|Левит|Числа|Второзаконие|Иисус Навин|Судьи|Руфь|1 Царств|2 Царств|3 Царств|4 Царств|1 Паралипоменон|2 Паралипоменон|Ездра|Неемия|Есфирь|Иов|Псалтирь|Притчи|Екклесиаст|Песня Песней|Исаия|Иеремия|Плач Иеремии|Иезекииль|Даниил|Осия|Иоиль|Амос|Авдий|Иона|Михей|Наум|Аввакум|Софония|Аггей|Захария|Малахия|От Матфея|От Марка|От Луки|От Иоанна|Деяния|К Римлянам|1 Коринфянам|2 Коринфянам|К Галатам|К Ефесянам|К Филиппийцам|К Колоссянам|1 Фессалоникийцам|2 Фессалоникийцам|1 Тимофею|2 Тимофею|К Титу|К Филимону|К Евреям|Иакова|1 Петра|2 Петра|1 Иоанна|2 Иоанна|3 Иоанна|Иуды|Откровение',
};
const CONN = {
  hi: { 'see also': 'यह भी देखें', 'see': 'देखें', 'cf.': 'तुलना करें', 'via': 'के द्वारा', 'as cited in': 'जैसा उद्धृत है', 'as cited by': 'जिन्होंने उद्धृत किया', 'cited in': 'उद्धृत', 'cited by': 'उद्धृत', 'citing': 'उद्धृत करते हुए', 'quoting': 'उद्धरण देते हुए', 'referencing': 'संदर्भ देते हुए', 'and': 'और' },
  es: { 'see also': 'véase también', 'see': 'véase', 'cf.': 'cf.', 'via': 'vía', 'as cited in': 'citado en', 'as cited by': 'citado por', 'cited in': 'citado en', 'cited by': 'citado por', 'citing': 'citando a', 'quoting': 'citando a', 'referencing': 'con referencia a', 'and': 'y' },
  pt: { 'see also': 'veja também', 'see': 'veja', 'cf.': 'cf.', 'via': 'via', 'as cited in': 'citado em', 'as cited by': 'citado por', 'cited in': 'citado em', 'cited by': 'citado por', 'citing': 'citando', 'quoting': 'citando', 'referencing': 'com referência a', 'and': 'e' },
  zh: { 'see also': '另见', 'see': '见', 'cf.': '参', 'via': '经由', 'as cited in': '引自', 'as cited by': '为下列所引', 'cited in': '引自', 'cited by': '为下列所引', 'citing': '引用', 'quoting': '引用', 'referencing': '参照', 'and': '和' },
  ru: { 'see also': 'см. также', 'see': 'см.', 'cf.': 'ср.', 'via': 'через', 'as cited in': 'цитируется в', 'as cited by': 'цитируется у', 'cited in': 'цитируется в', 'cited by': 'цитируется у', 'citing': 'цитируя', 'quoting': 'цитируя', 'referencing': 'со ссылкой на', 'and': 'и' },
};
const VV = {
  hi: ['पद {n}', 'पद {n}'], es: ['v. {n}', 'vv. {n}'], pt: ['v. {n}', 'vv. {n}'], zh: ['第{n}节', '第{n}节'], ru: ['ст. {n}', 'ст. {n}'],
};
const NAMES = { // commentators and Church Fathers; commentary abbreviations (Gill, MHC, CBSC ...) stay as they are
  hi: { Calvin: 'कैल्विन', Luther: 'लूथर', Augustine: 'ऑगस्टीन', Chrysostom: 'क्रिसोस्तम', Jerome: 'जेरोम', Josephus: 'योसेफ़स', Origen: 'ओरिजेन', Ambrose: 'एम्ब्रोस', Bede: 'बीड', Theophylact: 'थियोफ़िलैक्ट', Targum: 'तर्गुम' },
  es: { Calvin: 'Calvino', Luther: 'Lutero', Augustine: 'Agustín', Chrysostom: 'Crisóstomo', Jerome: 'Jerónimo', Josephus: 'Josefo', Origen: 'Orígenes', Ambrose: 'Ambrosio', Bede: 'Beda', Theophylact: 'Teofilacto', Targum: 'Targum' },
  pt: { Calvin: 'Calvino', Luther: 'Lutero', Augustine: 'Agostinho', Chrysostom: 'Crisóstomo', Jerome: 'Jerônimo', Josephus: 'Josefo', Origen: 'Orígenes', Ambrose: 'Ambrósio', Bede: 'Beda', Theophylact: 'Teofilacto', Targum: 'Targum' },
  zh: { Calvin: '加尔文', Luther: '路德', Augustine: '奥古斯丁', Chrysostom: '屈梭多模', Jerome: '耶柔米', Josephus: '约瑟夫', Origen: '俄利根', Ambrose: '安波罗修', Bede: '比德', Theophylact: '提阿非拉特', Targum: '他尔根' },
  ru: { Calvin: 'Кальвин', Luther: 'Лютер', Augustine: 'Августин', Chrysostom: 'Златоуст', Jerome: 'Иероним', Josephus: 'Иосиф Флавий', Origen: 'Ориген', Ambrose: 'Амвросий', Bede: 'Беда', Theophylact: 'Феофилакт', Targum: 'Таргум' },
};
const hi = JSON.parse(fs.readFileSync(process.argv[2] || '/media/sf_Tasks/output/BibleModules/hi/hi.json', 'utf8'));
L.hi = Array.from({ length: 66 }, (_, i) => hi.books[String(i + 1)].long).join('|');
for (const [lang, names] of Object.entries(L)) {
  const arr = names.split('|');
  if (arr.length !== 66) throw new Error(`${lang}: ${arr.length} names`);
  const books = {};
  arr.forEach((n, i) => { books[i + 1] = n; });
  fs.writeFileSync(path.join(__dirname, `${lang}.json`), `${JSON.stringify({ lang, books, v: VV[lang][0], vv: VV[lang][1], connectors: CONN[lang], names: NAMES[lang] }, null, 1)}\n`);
}
