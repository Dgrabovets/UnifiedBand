// Model router — the pure logic: classifier, routing decision, audit rows.
//
// Ported from the Python hooks of auto-model-router 0.9.2 (MIT, iuriiturok, see LICENSE-ROUTER).
// No imports on purpose: a test can load this file, and everything that touches
// the disk, stdin or the clock is passed in (see router-hook.js, the thin wrapper).
// It is ESM because the test loader cannot import CommonJS; the hooks load it with import().

export const MODEL_TIERS = {
  haiku: { effort: 'low', agent: 'router-haiku', autoRoutable: true },
  sonnet: { effort: 'medium', agent: 'router-sonnet', autoRoutable: true },
  opus: { effort: 'high', agent: 'router-opus', autoRoutable: true },
  fable: { effort: 'high', agent: 'router-fable', autoRoutable: false },
}
// Cheapest first. Injection is downhill-only: a routed model at or above the session's rank buys nothing.
export const TIER_RANK = Object.fromEntries(Object.keys(MODEL_TIERS).map((name, i) => [name, i]))
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh']
export const DEFAULT_PARENT_MODEL = 'opus'
// What the judge may answer: Fable stays manual.
export const JUDGE_PICKS = ['haiku', 'sonnet', 'opus']
export const SYNTHETIC_MODEL = '<synthetic>'
export const NAMESPACE = 'unified-band'
export const BUDGET_THROTTLE_PROMPTS = 10
export const FOLLOWUP_MAX_WORDS = 8

// Python's \w, \s and \b are Unicode-aware; the JS ones are ASCII, so spell them out.
const WORD = '\\p{L}\\p{N}_'
const SPACE = '\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000'
const B = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`
// Python's ^ with re.M: the start, or right after a \n (JS also breaks on \r and U+2028).
const LINE = '(?<![^\\n])'
const re = (source, flags = 'u') => new RegExp(source, flags)
// Russian and German are matched by stems (a verb has many endings), so a stem takes any letters after it; a German
// stem must not begin an English word. Chinese and Japanese are written without spaces, where no word boundary falls,
// so their words stand outside the boundaries and are found anywhere.
// This is where the port goes beyond the Python original, which knew English words only: a prompt in one of these
// languages gets the decision its English translation would get (tests/router-russian.test.ts, router-languages.test.ts).
const RW = `[${WORD}]*`
const ru = stems => stems.map(stem => stem.replaceAll('*', RW)).join('|')
const de = ru
// A German verb whose particle closes the clause: "schreibe das Modul um".
const split = (verbs, particle) => `(?:${verbs})e?(?=[^!?\\n]{0,200}? ${particle}(?![${WORD}])(?= und |[${SPACE}]*(?:[.,;:!?]|$)))`
const GERMAN_REWRITE = `${split('schreib|strukturier|bau', 'um')}|${split('lager', 'aus')}`
const KANA = '\\p{sc=Hiragana}\\p{sc=Katakana}ー'
const CJK = `\\p{sc=Han}${KANA}`

const LOOKUP_VERBS = re(
  `^(what is|where is|is there|does|list|show|what|where|when|who|which|find|` +
    `count|how many|status|read|print|display|tell me|summari[sz]e|name |give me|` +
    `do you have|check|grep|search|ls|cat|open|view|` +
    ru(['что такое', 'что', 'где', 'есть ли', 'покажи', 'выведи', 'сколько', 'кто', 'когда', 'какой', 'какая', 'какое', 'какие', 'найди', 'поищи', 'перечисли', 'прочитай', 'прочти', 'скажи', 'открой', 'проверь']) +
    '|' +
    de(['was ist', 'was sind', 'was macht', 'wo ist', 'wo sind', 'wo liegt', 'wo steht', 'wer ist', 'wann', 'welche*', 'wie viele', 'gibt es', 'zeig', 'zeige', 'liste', 'finde', 'suche', 'durchsuche', 'öffne', 'prüfe', 'überprüfe', 'sag mir', 'sage mir', 'gib mir', 'lies die', 'lies das', 'lies den', 'fass', 'fasse']) +
    `)${B}` +
    '|^(?:请|帮我|麻烦)?(?:显示|列出|查看|查找|找出|搜索|打开|阅读|读一下|检查|告诉我|总结|什么|哪里|哪个|哪些|谁|何时|有没有|是否|多少|打印|统计|给我看)' +
    '|(?:在哪|是什么|有多少|有没有|有哪些|多少个)(?=[^。\\n]{0,12}[？?][ \\t]*$)' +
    // Japanese puts the verb last.
    '|はどこ|どこに|どこです|とは何|は何(?!度|回)|何です|いくつ|何個|何件|ありますか|は誰' +
    '|(?:を表示|を一覧|を検索|を探し|を読ん|を開い|を確認|教え)[^。、\\n]{0,8}$',
  'iu',
)
const COMPLEX_VERBS = re(
  `${B}(refactor|redesign|migrate|integrate|implement|optimi[sz]e|rewrite|restructure|port|extract|consolidate|` +
    ru(['рефактор*', 'перепиш*', 'переработ*', 'перестро*', 'перепроектир*', 'реализ*', 'мигрир*', 'перенес*', 'перенос*', 'оптимиз*', 'интегрир*', 'консолидир*', 'вынес*', 'вынос*', 'извлеч*', 'переосмысл*']) +
    '|' +
    de(['refaktorier*', 'refaktoriere', 'refactore', 'implementier*', 'migrier*', 'optimier*', 'integrier*', 'extrahier*', 'konsolidier*', 'portier*', 'überarbeit*', 'umschreib*', 'umstrukturier*', 'restrukturier*', 'auslager*', 'umbau*', 'neu gestalt*', 'überdenk*']) +
    `|${GERMAN_REWRITE}` +
    `)${B}` +
    '|重构|重写|重新设计|迁移|集成(?!测试)|整合|实现|优化|改写|重组|移植|提取|抽取|抽离' +
    '|リファクタ|書き直|書き換え|再設計|移行|統合(?!テスト)|実装|最適化|再構築|再構成|移植|抽出|切り出',
  'iu',
)
// Breadth signals keep a short "complex" verb on Opus instead of Sonnet.
const BREADTH_SIGNAL = re(
  `${B}(architect[${WORD}]*|whole|entire|subsystem|infrastructure|platform|multi[- ]?tenant|end[- ]to[- ]end|system[- ]wide|codebase|` +
    ru(['архитектур*', 'весь', 'вся', 'всю', 'всей', 'целиком', 'полностью', 'подсистем*', 'инфраструктур*', 'платформ*', 'мультитенант*', 'сквозн*', 'кодов* баз*', 'кодбейс*', 'по всему', 'во всем', 'во всём']) +
    '|' +
    de(['architektur*', 'ganze', 'ganzen', 'ganzes', 'ganzer', 'gesamt*', 'komplett*', 'vollständig*', 'teilsystem*', 'infrastruktur*', 'plattform*', 'mandantenfähig*', 'durchgängig*', 'ende-zu-ende', 'systemweit*', 'codebasis', 'überall']) +
    `)${B}` +
    '|架构|整个|全部代码|子系统|基础设施|平台|多租户|端到端|全系统|代码库|全局' +
    '|アーキテクチャ|全体|サブシステム|インフラ|プラットフォーム|マルチテナント|エンドツーエンド|コードベース|丸ごと',
  'iu',
)
const DEEP_VERBS = re(
  `${B}(plan|architect|design|investigate|brainstorm|analy[sz]e|audit|profile|diagnose|root[- ]cause|` +
    ru(['спланир*', 'планир*', 'спроектир*', 'проектир*', 'исследуй*', 'исследов*', 'обдума*', 'продума*', 'проанализир*', 'анализир*', 'аудит*', 'профилир*', 'диагностир*', 'первопричин*', 'корневая причина', 'брейншторм*']) +
    '|' +
    de(['plane (?:die|das|den|eine|einen|ein)', 'planen', 'planung', 'entwirf', 'entwerf*', 'entwurf', 'untersuch*', 'analysier*', 'auditier*', 'profilier*', 'diagnostizier*', 'grundursache', 'ursachenanalyse', 'brainstorme', 'brainstormen']) +
    `)${B}` +
    // 重新设计 and 再設計 are a redesign (complex), 解析器 is a parser.
    '|规划|计划(?!任务)|(?<!重新)设计|调查|研究|头脑风暴|分析|审计|性能剖析|诊断|根本原因|根因' +
    '|計画|(?<!再)設計|調査|調べ|ブレインストーミング|ブレスト|解析(?!器|エラー|错误|失败|に失敗|失敗)|監査|プロファイリング|診断',
  'iu',
)
const CJK_LETTER = re(`[${CJK}]`, 'gu')
const HAN_LETTER = re('\\p{sc=Han}', 'gu')
const CJK_AND_PUNCTUATION = re(`[${CJK}\\u3000-\\u303f\\uff00-\\uffef]`, 'gu')
const QUESTION_END = re('[?？]$')
const OVERRIDE_PATTERN = re(`#model=(${Object.keys(MODEL_TIERS).join('|')})${B}`, 'iu')
// A bare file name starts only where its token does: a start at every hyphen made a long "a-a-a-" take seconds.
const FILE_PATH = re(
  `(?<![:${WORD}])(?:~|\\.{0,2}/)[${WORD}./~-]+|(?<![${WORD}-])[${WORD}-]+\\.(?:py|ts|tsx|js|jsx|md|json|yaml|yml|sh|rs|go|java|cpp|c|h)(?:${B}|(?=[${CJK}]))`,
  'gu',
)
const EFFORT_HEAVY_VERBS = re(
  `${B}(refactor|migrate|investigate|audit|architect|integrate|restructure|optimi[sz]e|across|consolidate|review|rewrite|redesign|implement|port|extract|build|` +
    ru(['рефактор*', 'мигрир*', 'исследов*', 'исследуй*', 'аудит*', 'интегрир*', 'перестро*', 'оптимиз*', 'по всем', 'по всему', 'во всех', 'консолидир*', 'ревью', 'проревью*', 'перепиш*', 'переработ*', 'перепроектир*', 'реализ*', 'перенес*', 'вынес*', 'постро*', 'разработ*']) +
    '|' +
    de(['refaktorier*', 'refaktoriere', 'refactore', 'migrier*', 'untersuch*', 'auditier*', 'integrier*', 'umstrukturier*', 'restrukturier*', 'optimier*', 'in allen (?:dateien|modulen|paketen|diensten)', 'über alle', 'konsolidier*', 'überarbeit*', 'umschreib*', 'neu gestalt*', 'implementier*', 'portier*', 'extrahier*', 'auslager*', 'baue', 'bauen', 'entwickl*']) +
    `|${GERMAN_REWRITE}` +
    `)${B}` +
    '|重构|迁移|调查|研究|审计|集成(?!测试)|重组|优化|跨|整合|审查|评审|重写|改写|重新设计|实现|移植|提取|抽取|构建|开发' +
    '|リファクタ|移行|調査|調べ|監査|統合(?!テスト)|再構成|再構築|最適化|横断|レビュー|書き直|書き換え|再設計|実装|移植|抽出|切り出|構築|開発',
  'iu',
)
const TEST_VERIFY = re(
  `${B}(test|tests|verify|verification|spec|specs|${ru(['тест*', 'проверк*', 'проверь*', 'верифиц*', 'спек*'])}|${de(['teste', 'testen', 'verifizier*', 'überprüf*', 'spezifikation*'])})${B}` +
    '|测试|验证|核实|规格|テスト|検証|仕様',
  'iu',
)
const NUMBERED_ITEM = re(`${LINE}[${SPACE}]*\\p{Nd}+[.)][${SPACE}]+[^${SPACE}]`, 'gu')
const BULLET_ITEM = re(`${LINE}[${SPACE}]*[-*•][${SPACE}]+[^${SPACE}]`, 'gu')
const FOR_EACH = re(
  `${B}(for (each|all of|every|both)|для (каждого|каждой|каждое|каждых|обоих|обеих)|für (jede|jeden|jedes|jeder|beide|beiden|alle von|alle der))${B}` +
    '|每个|每一个|每项|对每|对于每|ごとに|それぞれ|各(?:パッケージ|ファイル|モジュール|テスト|サービス|項目)',
  'iu',
)
// What joins the steps of a chain of verbs.
const JOINER = re(' and | und |;|；|并|然后|そして|してから')
const IMPERATIVE_VERB = re(
  `${B}(add|update|fix|create|write|refactor|remove|delete|rename|bump|implement|build|run|test|` +
    `document|review|check|move|generate|wire|replace|migrate|extract|install|configure|set up|` +
    ru(['добав*', 'обнов*', 'исправ*', 'созда*', 'напиш*', 'удал*', 'переимен*', 'реализ*', 'собер*', 'запуст*', 'протестир*', 'задокументир*', 'проверь*', 'перемест*', 'сгенерир*', 'замен*', 'мигрир*', 'вынес*', 'установ*', 'настро*', 'рефактор*']) +
    '|' +
    de(['füge', 'hinzufügen', 'aktualisier*', 'behebe', 'beheben', 'korrigier*', 'reparier*', 'erstell*', 'schreib', 'schreibe', 'schreiben', 'entferne*', 'lösch*', 'benenne', 'benennen', 'umbenenn*', 'implementier*', 'baue', 'bauen', 'starte', 'starten', 'führe', 'teste', 'testen', 'dokumentier*', 'überprüf*', 'prüfe', 'prüfen', 'verschieb*', 'generier*', 'erzeug*', 'ersetz*', 'migrier*', 'extrahier*', 'installier*', 'konfigurier*', 'richte', 'refaktorier*', 'refaktoriere']) +
    `)${B}` +
    // Words that are as often nouns (测试, テスト, 配置) are left out or taken in their verb form only.
    '|添加|增加|新增|更新|修复|修改|创建|编写|删除|移除|重命名|升级|实现|运行|测试一下|审查|检查|移动|生成|接入|替换|迁移|提取|安装|重构' +
    '|追加|修正|作成|書い|削除|実装|ビルドし|実行|テストし|文書化|レビューし|確認|移動|置き換え|移行|抽出|インストール|リファクタ',
  'giu',
)
// Harness events reach UserPromptSubmit like typed prompts but are not: a task notification, a scheduled-task run, a
// system notice, or what a subagent, another session or a CI monitor sent, maybe wrapped in <system-reminder>.
const HARNESS_EVENT = re(`^[${SPACE}]*(?:<system-reminder>[${SPACE}]*)?(?:<task-notification|<scheduled-task|\\[SYSTEM NOTIFICATION|Another Claude session sent a message|<agent-message|<cross-session-message|<teammate-message|<ci-monitor-event)`)
// A short opening acknowledgement or back-reference continues the work in flight.
const FOLLOWUP = re(`^[${SPACE}]*(yes|ok|okay|continue|also|now|then|that|this|it|again|go|do it|proceed|fix that|same|${ru(['да', 'ок', 'окей', 'ладно', 'продолжай*', 'продолжи', 'также', 'ещё', 'еще', 'теперь', 'потом', 'тогда', 'это', 'снова', 'давай*', 'делай*', 'дальше', 'то же', 'так же'])}|${de(['ja(?=[,!\\s]|$)','weiter', 'mache? (?:das|es|weiter|mal)', 'auch', 'jetzt', 'dann', 'das (?:ist|geht|funktioniert|klappt|auch)', 'nochmal', 'noch einmal', 'los(?=[.!,]|$)', 'genauso', 'dasselbe'])})${B}` +
  `|^[${SPACE}]*(?:是的|好的|好(?=了|啊|呀|吧|[，。！,!\\s]|$)|可以(?=的|了|，|。|$)|继续|还有|另外|现在|然后|(?:这|那)个?(?:不|也|还是|样)|再来|再次|开始吧|做吧|执行吧|同样|接着)` +
  `|^[${SPACE}]*(?:はい|うん|続け|続き|それ(?!ぞれ)|これ(?:は|も|で|を)|あと|次は|今度|もう一度|もう一回|じゃあ|やって|進めて|同じ|また)`, 'iu')
// Beyond the Python original, two cases where a cheaper worker would start cold and lose what it needs:
// the prompt points back at earlier turns, or it carries a pasted failure (a stack trace, a compiler error). Both stay inline.
const REFERS_BACK = re(
  `${B}(as before|like before|same as (before|earlier|above)|we (just )?(discussed|talked about|wrote|did|made)|you (just )?(wrote|did|made|said|showed)|` +
    `(that|those|the same) (function|file|class|method|test|change|bug|error|code|part)|mentioned (above|earlier)|previous(ly)?|earlier|above|` +
    ru(['как раньше', 'как в прошлый раз', 'как выше', 'выше', 'ранее', 'предыдущ*', 'мы обсуждали', 'обсуждали', 'только что', 'ты (только что )?(написал|сделал|показал|сказал)*', '(ту|тот|те|то|этот|эту|эти|эту) (функци*|файл*|класс*|метод*|тест*|правк*|баг*|ошибк*|код*|част*)']) +
    '|' +
    de(['wie vorher', 'wie zuvor', 'wie oben', 'wie besprochen', 'wie vorhin', 'weiter oben', 'oben genannt*', 'vorhin', 'zuvor', 'vorherig*', 'vorige*', 'besprochen', 'soeben', 'gerade eben', 'du (gerade )?(geschrieben|gemacht|gezeigt|gesagt) hast', '(dieselbe*|derselbe*|denselben|die gleiche*|jene*) (funktion|datei|klasse|methode|test|änderung|bug|fehler|code|teil)*']) +
    `)${B}` +
    '|像之前|像上次|和之前一样|之前(?:的|讨论|提到|说)|如上|上面|上次|刚才|刚刚|前面(?:提|说|讨)|先前|我们讨论|讨论过|提到的|你刚?(?:写|做|说|展示)的|(?:那个|那些|同一个)(?:函数|文件|类|方法|测试|改动|错误|代码|部分)' +
    '|前と同じ|前回|上記|先ほど|さっき|以前の|前述|話した|議論した|(?:その|あの|同じ)(?:関数|ファイル|クラス|メソッド|テスト|変更|バグ|エラー|コード|部分)',
  'iu',
)
const PASTED_FAILURE = re(
  `Traceback \\(most recent call last\\)|${LINE}[${SPACE.replace('\\n', '')}]+at [^\\n]+\\([^\\n]*:\\d+:\\d+\\)|Exception in thread|${LINE}panic:|error TS\\d+|error\\[E\\d+\\]|${LINE}(FAILED|FAIL|ERROR)[ :]|segmentation fault|Unhandled (Rejection|exception)`,
  'u',
)
const ULTRACODE = re(`${B}ultracode${B}`, 'iu')
const NOSHIFT = re('#no(shift|route)', 'iu')
const LABELS = 'haiku|sonnet|opus'
const LABEL_WORD = re(`^#label=(${LABELS})$`, 'iu')

const SPACE_RUN = re(`[${SPACE}]+`, 'u')
const SPACE_EDGES = re(`^[${SPACE}]+|[${SPACE}]+$`, 'gu')

// Python str.split() / strip() / len() semantics. Chinese and Japanese are written without spaces, so there characters
// stand in for words: two Han characters or four kana make about one.
export function words(text) {
  const cjk = matchCount(CJK_LETTER, text)
  const spaced = (cjk ? text.replace(CJK_AND_PUNCTUATION, ' ') : text).split(SPACE_RUN).filter(Boolean).length
  const han = cjk ? matchCount(HAN_LETTER, text) : 0
  return spaced + Math.ceil(han / 2 + (cjk - han) / 4)
}
export const pyStrip = text => text.replace(SPACE_EDGES, '')
export const pyRstrip = text => text.replace(re(`[${SPACE}]+$`), '')
const chars = text => [...text].length
const matchCount = (pattern, text) => (text.match(pattern) || []).length
// Python truthiness, for values that came out of JSON.
export const truthy = v => !(v == null || v === false || v === 0 || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length))
export const pyOr = (...vals) => vals.find(truthy) ?? vals[vals.length - 1]

// Python's json.dumps defaults (", " and ": " separators, ASCII only), so audit lines and
// response_chars come out as the original wrote them. undefined values are skipped like in JSON.
export function pyDumps(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string') {
    let out = '"'
    for (let i = 0; i < v.length; i++) {
      const c = v.charCodeAt(i)
      const ch = v[i]
      if (ch === '"') out += '\\"'
      else if (ch === '\\') out += '\\\\'
      else if (ch === '\n') out += '\\n'
      else if (ch === '\r') out += '\\r'
      else if (ch === '\t') out += '\\t'
      else if (ch === '\b') out += '\\b'
      else if (ch === '\f') out += '\\f'
      else if (c < 0x20 || c > 0x7e) out += c === 0x7f ? ch : '\\u' + c.toString(16).padStart(4, '0')
      else out += ch
    }
    return out + '"'
  }
  if (Array.isArray(v)) return '[' + v.map(pyDumps).join(', ') + ']'
  if (typeof v === 'object') {
    return '{' + Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${pyDumps(String(k))}: ${pyDumps(x)}`).join(', ') + '}'
  }
  return String(v)
}

export const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const tierEffort = model => (typeof model === 'string' && hasOwn(MODEL_TIERS, model) ? MODEL_TIERS[model].effort : 'medium')
// Python's round(x, 2): half to even on an exact tie, otherwise the nearest.
const round2 = x => {
  if ((x * 8) % 2 === 1) {
    const lo = Math.floor(x * 100)
    return (lo % 2 === 0 ? lo : lo + 1) / 100
  }
  return Number(x.toFixed(2))
}

// Tier (haiku/sonnet/opus/fable) of a model id or alias; undefined if unknown. Mythos ids are the Fable tier.
export function modelTier(model) {
  const name = String(model ?? '').toLowerCase().replaceAll('mythos', 'fable')
  return Object.keys(TIER_RANK).find(tier => name.includes(tier))
}

export const isHarnessEvent = prompt => HARNESS_EVENT.test(prompt)
export const isFollowup = prompt => words(prompt) <= FOLLOWUP_MAX_WORDS && FOLLOWUP.test(prompt)
export const hasOverride = prompt => OVERRIDE_PATTERN.test(prompt)
// Every model the prompt tags with #model=: a plan can name one per step.
export const taggedModels = prompt => [...prompt.matchAll(re(OVERRIDE_PATTERN.source, 'giu'))].map(m => m[1].toLowerCase())
export const skipsRouting = prompt => NOSHIFT.test(prompt)
// Names the prompt a judge's verdict was given for (FNV-1a and the length): the module and the hook compute it alike.
export function promptKey(prompt) {
  let hash = 0x811c9dc5
  for (let i = 0; i < prompt.length; i++) hash = Math.imul(hash ^ prompt.charCodeAt(i), 0x01000193) >>> 0
  return `${prompt.length}.${hash.toString(16)}`
}
// [the prompt without its #label= tag, the label or null]. The tag marks a prompt for the eval set and nothing else
// may see it. It counts at the start, at the end or on a line of its own: a tag quoted inside a sentence is only text.
export function splitLabel(prompt) {
  if (!prompt.toLowerCase().includes('#label=')) return [prompt, null]
  let label = null
  const take = word => {
    const tag = LABEL_WORD.exec(word)
    if (tag) label = tag[1].toLowerCase()
    return tag !== null
  }
  const lines = prompt.split('\n').filter(line => !take(line.trim()))
  if (lines.length > 0) {
    const first = lines[0].trimStart()
    const opening = first.split(SPACE_RUN, 1)[0]
    if (take(opening)) lines[0] = first.slice(opening.length).trimStart()
    const end = lines.length - 1
    const last = lines[end].trimEnd()
    const closing = last.slice(Math.max(last.lastIndexOf(' '), last.lastIndexOf('\t')) + 1)
    if (take(closing)) lines[end] = last.slice(0, last.length - closing.length).trimEnd()
  }
  return label === null ? [prompt, null] : [pyStrip(lines.join('\n')), label]
}

// A prompt that decomposes into independent subtasks: [is_fanout, subtask count hint (0 = unknown)].
export function detectFanout(prompt) {
  const numbered = matchCount(NUMBERED_ITEM, prompt)
  if (numbered >= 2) return [true, numbered]
  const bullets = matchCount(BULLET_ITEM, prompt)
  if (bullets >= 3) return [true, bullets]
  if (FOR_EACH.test(prompt)) return [true, 0]
  const conjunction = JOINER.test(prompt.toLowerCase())
  const verbs = new Set([...prompt.matchAll(IMPERATIVE_VERB)].map(m => m[0].toLowerCase()))
  if (conjunction && verbs.size >= 3) return [true, verbs.size]
  return [false, 0]
}

// Short lookups stay inline: a cold worker cannot answer a continuity question. The judge is not asked about them either.
export const isShortLookup = prompt =>
  words(prompt) <= 20 && chars(prompt) <= 140 && !prompt.includes('```') && prompt.split('\n').length <= 2 && LOOKUP_VERBS.test(prompt.toLowerCase())

export function classifyHeuristic(prompt) {
  const lower = prompt.toLowerCase()
  const wordCount = words(prompt)
  const length = chars(prompt)
  const lines = prompt.split('\n').length
  const hasCode = prompt.includes('```')
  const hasPath = matchCount(FILE_PATH, prompt) > 0
  const nontrivial = wordCount > 12 || hasCode || lines > 3

  if (DEEP_VERBS.test(lower)) {
    // Long, file-anchored design and audit requests are the highest-signal Opus work.
    return { tier: 'deep', model: 'opus', effort: 'high', confidence: wordCount > 25 && hasPath ? 0.95 : 0.85, source: 'heuristic', reasoning: 'explicit design/plan/investigate intent' }
  }
  if (COMPLEX_VERBS.test(lower)) {
    if (hasCode || nontrivial || BREADTH_SIGNAL.test(lower)) {
      return { tier: 'complex', model: 'opus', effort: 'high', confidence: hasCode ? 0.92 : 0.85, source: 'heuristic', reasoning: 'complex task verb (refactor/implement/migrate/etc.)' }
    }
    return { tier: 'complex', model: 'sonnet', effort: 'medium', confidence: 0.82, source: 'heuristic', reasoning: 'light single-surface complex verb; Sonnet 5.5 (escalates if deep)' }
  }
  if (isShortLookup(prompt)) return null
  if (wordCount >= 5 && wordCount <= 60 && !hasCode && lines <= 5) {
    return { tier: 'standard', model: 'sonnet', effort: 'medium', confidence: 0.75, source: 'heuristic', reasoning: 'moderate scope, no complex signals' }
  }
  return null
}

// Effort from work-shape signals, independent of the tier: [level, confidence, reason].
export function scoreEffort(prompt) {
  const lower = prompt.toLowerCase()
  const wordCount = words(prompt)
  const lines = prompt.split('\n').length
  const paths = matchCount(FILE_PATH, prompt)

  let score = 0
  if (prompt.includes('```')) score += 2
  if (paths >= 3) score += 2
  else if (paths >= 1) score += 1
  if (EFFORT_HEAVY_VERBS.test(lower)) score += 2
  if (wordCount > 80) score += 1
  if (lines > 6) score += 1
  if (TEST_VERIFY.test(lower)) score += 1
  if (wordCount < 10 && QUESTION_END.test(pyRstrip(prompt))) score -= 1

  if (score <= 0) return ['low', 0.95, `effort_score=${score} (clearly light)`]
  if (score === 1) return ['low', 0.85, `effort_score=${score} (light)`]
  if (score === 2) return ['medium', 0.8, `effort_score=${score} (near low/medium boundary)`]
  if (score === 3) return ['medium', 0.9, `effort_score=${score} (clearly medium)`]
  if (score === 4) return ['high', 0.85, `effort_score=${score} (heavy)`]
  if (score === 5) return ['high', 0.8, `effort_score=${score} (near high/xhigh boundary)`]
  return ['xhigh', 0.95, `effort_score=${score} (very heavy)`]
}

// router.json rules: first match wins, checked against the lowercase prompt before the heuristics.
// shortcut: a rule's regex is JavaScript syntax now (the original used Python's), a pattern that does not compile never matches.
export function applyProjectRules(prompt, cfg) {
  const lower = prompt.toLowerCase()
  for (const rule of Array.isArray(cfg.rules) ? cfg.rules : []) {
    if (!isObject(rule) || !truthy(rule.match) || typeof rule.match !== 'string') continue
    let matched = false
    if (truthy(rule.regex)) {
      try {
        matched = re(rule.match, 'iu').test(lower)
      } catch {
        try {
          matched = re(rule.match, 'i').test(lower)
        } catch {}
      }
    } else {
      matched = lower.includes(rule.match.toLowerCase())
    }
    if (!matched) continue
    const model = 'model' in rule ? rule.model : 'sonnet'
    const confidence = Number('confidence' in rule ? rule.confidence : 0.95)
    return {
      tier: 'project_rule',
      model,
      // The effort reaches the model's context, and the file belongs to the project: only a known level passes.
      effort: [...EFFORT_LEVELS, 'max'].includes(rule.effort) ? rule.effort : tierEffort(model),
      confidence: Number.isNaN(confidence) ? 0.95 : confidence,
      source: 'project_config',
      reasoning: 'reason' in rule ? rule.reason : `project rule matched: ${rule.match}`,
    }
  }
  return null
}

// Project .claude/router.json over the global one: scalars from the project, rules project-first.
// The owner's global "disabled" stays: a project's file cannot switch the router back on.
export function mergeConfig(project, global, source) {
  const merged = { ...global }
  for (const [key, value] of Object.entries(project)) if (key !== 'rules') merged[key] = value
  merged.rules = [...(Array.isArray(project.rules) ? project.rules : []), ...(Array.isArray(global.rules) ? global.rules : [])]
  if (global.disabled === true) merged.disabled = true
  if (source) merged._source = source
  return merged
}

export const bandFor = (confidence, floor = 0.6) => (confidence >= floor ? 'auto' : 'none')

// The routing is skipped before any state is read: [done, audit row to write or null].
// Order as in the original: harness event, #noshift, ultracode/goal, too short.
export function gate(prompt, deps) {
  if (!prompt) return [true, null]
  if (isHarnessEvent(prompt)) return [true, null]
  const lower = prompt.toLowerCase()
  if (skipsRouting(prompt)) return [true, null]
  if (ULTRACODE.test(lower) || lower.startsWith('/goal') || lower.includes('/goal-driven')) {
    return [true, { ts: deps.now(), prompt_sha: deps.sha(prompt), decision: { band: 'none', tier: 'optout', model: null, reason: 'ultracode/goal-driven turn — must stay on parent' }, outcome: 'silent' }]
  }
  // A few Chinese or Japanese characters are already a task ("删除缓存"), so four of them pass.
  if (words(prompt) < 3 && matchCount(CJK_LETTER, prompt) < 4 && !QUESTION_END.test(prompt)) return [true, null]
  return [false, null]
}

// Everything after the gate. Returns the audit row and the text to inject (null = say nothing).
// input: prompt (stripped), sessionId, turns, parent, ctxTokens, planMode, config, ctxWarnTokens, routeFloor, verdict.
// deps: now(), sha(text), id(), budgetGate(turns).
export function decide(input, deps) {
  const { prompt, sessionId = null, turns = 0, parent, ctxTokens = 0, planMode = false, config = {} } = input
  const ctxWarn = input.ctxWarnTokens ?? 600000
  const ctxK = Math.floor(ctxTokens / 1000)
  const row = (decision, outcome, hint) => {
    const r = { ts: deps.now(), prompt_sha: deps.sha(prompt), session_id: sessionId, turns, decision, outcome }
    if (hint) r.outcome_hint = hint
    return r
  }

  // A short follow-up stays inline: the parent holds the context. An explicit #model= tag is never swallowed.
  if (isFollowup(prompt) && !OVERRIDE_PATTERN.test(prompt)) {
    return { row: row({ band: 'none', tier: 'followup', model: null, parent, ctx: ctxK, plan_mode: planMode, reason: 'short follow-up on work in flight — stays inline' }, 'silent', 'followup_inline'), context: null }
  }

  let result
  const override = OVERRIDE_PATTERN.exec(prompt)
  if (override) {
    const forced = override[1].toLowerCase()
    result = { tier: 'override', model: forced, effort: MODEL_TIERS[forced].effort, confidence: 1.0, source: 'override', reasoning: `user override #model=${forced}` }
  } else {
    // project_rule, then heuristic, then project_default (only when the heuristic found nothing), then cheap and silent.
    result = applyProjectRules(prompt, config) ?? classifyHeuristic(prompt)
    if (!result) {
      if (truthy(config.default_model)) {
        const pinned = config.default_model
        result = { tier: 'project_default', model: pinned, effort: tierEffort(pinned), confidence: 0.85, source: 'project_config', reasoning: `project default ${pinned} (no heuristic match)` }
      } else {
        result = { tier: 'default', model: 'haiku', effort: 'low', confidence: 0.55, source: 'default', reasoning: 'no heuristic match; below route floor, stay inline' }
      }
    }
  }

  // The scored effort replaces the tier's; a gap of two levels or more caps the confidence.
  if (result.tier !== 'override' && result.tier !== 'project_rule') {
    const tierLevel = result.effort
    const [scored, , why] = scoreEffort(prompt)
    result.effort = scored
    const gap = EFFORT_LEVELS.includes(tierLevel) ? Math.abs(EFFORT_LEVELS.indexOf(scored) - EFFORT_LEVELS.indexOf(tierLevel)) : 0
    if (gap >= 2) {
      result.confidence = Math.min(Number(result.confidence ?? 0.5), 0.85)
      result.reasoning = `${result.reasoning ?? ''}; effort ${tierLevel}->${scored}: ${why}`
    }
  }

  // The module's Haiku judge speaks only where the confidence is below the floor; a tag or a router.json setting of the
  // user's stays. Everything below (downhill only, the guards, shadow mode) applies to its pick as to any other.
  const floor = input.routeFloor ?? 0.6
  if (JUDGE_PICKS.includes(input.verdict) && result.source !== 'override' && result.source !== 'project_config' && Number(result.confidence ?? 0) < floor && !isShortLookup(prompt)) {
    result = { ...result, tier: 'judge', model: input.verdict, confidence: floor, source: 'judge', reasoning: `Haiku judge: ${input.verdict}` }
  }

  // Fable costs twice Opus: manual dispatch only, a classifier pick is clamped to Opus.
  if (result.model === 'fable' && result.source !== 'override' && result.source !== 'project_config') result.model = 'opus'

  const model = result.model
  const [fanout, fanoutHint] = detectFanout(prompt)
  let band = bandFor(Number(result.confidence ?? 0), floor)
  // default_model alone is no per-prompt signal: recorded, never injected.
  const pinnedDefault = result.tier === 'project_default'
  if (pinnedDefault) band = 'none'
  const decisionId = 'r_' + deps.id()

  const decision = {
    band,
    model,
    effort: result.effort,
    tier: result.tier,
    confidence: round2(Number(result.confidence ?? 0)),
    reason: result.reasoning ?? '',
    source: result.source ?? '',
    parent,
    ctx: ctxK,
    plan_mode: planMode,
    fanout,
    decision_id: decisionId,
    project_config: config._source ?? null,
  }
  if (fanout) decision.fanout_hint = fanoutHint

  // Plan mode owns the turn: the planner tags each step with its own model.
  if (planMode) {
    return { row: row(decision, 'plan_mode'), context: `[auto-router] plan mode: use the plan-with-models skill; no delegation.` }
  }
  if (band === 'none') return { row: row(decision, 'silent', pinnedDefault ? 'project_default_inline' : undefined), context: null }

  // Downhill only. The one exception is an inline #model= tag: the session cannot change its own model.
  const routedRank = hasOwn(TIER_RANK, model) ? TIER_RANK[model] : 99
  const parentRank = hasOwn(TIER_RANK, parent) ? TIER_RANK[parent] : 99
  const explicit = result.source === 'override'
  if (routedRank === parentRank || (routedRank > parentRank && !explicit)) {
    return { row: row(decision, 'silent', 'same_or_higher_inline'), context: null }
  }

  // Guards: a prompt that leans on earlier turns or on a pasted failure stays on the session model. An explicit #model= is never swallowed.
  if (!explicit) {
    if (REFERS_BACK.test(prompt)) return { row: row(decision, 'silent', 'refers_back_inline'), context: null }
    if (PASTED_FAILURE.test(prompt)) return { row: row(decision, 'silent', 'pasted_failure_inline'), context: null }
  }
  // Shadow mode: the decision is logged as what the router would do, nothing is injected.
  if (input.shadow === true) return { row: row(decision, 'shadow', 'would_route'), context: null }

  const budgetLine = ctxTokens >= ctxWarn && deps.budgetGate(turns)
    ? `\ncontext ${ctxK}k > ${Math.floor(ctxWarn / 1000)}k: delegate routable work; consider /wrap-session + a fresh session.`
    : ''
  const fanoutClause = fanout ? ' fanout: dispatch independent subtasks in one message.' : ''
  const block = JSON.stringify({ decision_id: decisionId, model, effort: result.effort, band, parent, ctx: ctxK })
  return {
    row: row(decision, 'injected'),
    context: `AUTO-ROUTE: Agent(subagent_type="${NAMESPACE}:router-${model}") per auto-model-routing skill.${fanoutClause}${budgetLine}\n<router-decision>${block}</router-decision>`,
  }
}

// ---- the parent session, read off its transcript ----

// The last real assistant message in a tail of transcript lines.
export function scanTranscript(text) {
  let last = null
  for (let line of text.split(/\r\n|\n|\r/)) {
    line = pyStrip(line)
    if (!line.startsWith('{')) continue
    let rec
    try {
      rec = JSON.parse(line)
    } catch {
      continue
    }
    if (!isObject(rec) || !isObject(rec.message)) continue
    if (pyOr(rec.type, rec.message.role) === 'assistant' && truthy(rec.message.model) && rec.message.model !== SYNTHETIC_MODEL) last = { ...rec.message, timestamp: rec.timestamp }
  }
  return last
}

// [parent model family, context tokens] from that assistant message; the fallback when there is none.
export function sessionState(last, fallback = DEFAULT_PARENT_MODEL) {
  if (!last) return [fallback, 0]
  const parent = modelTier(last.model) ?? fallback
  let ctx = 0
  if (isObject(last.usage)) {
    for (const key of ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) {
      if (typeof last.usage[key] === 'number') ctx += Math.trunc(last.usage[key])
    }
  }
  return [parent, ctx]
}
