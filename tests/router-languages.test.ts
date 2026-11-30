import { expect, test } from 'claude-code/testing'

import { classifyHeuristic, decide, detectFanout, gate, isFollowup, scoreEffort, splitLabel, words } from '../hooks/router-core.mjs'

// German, Chinese and Japanese follow the rule of tests/router-russian.test.ts: a prompt gets the decision its English
// translation gets.
const deps = { now: () => 'T', sha: () => 'S', id: () => 'x', budgetGate: () => true }

// [English, German, Chinese, Japanese]
const PAIRS: [string, string, string, string][] = [
  // complex verbs, with and without breadth
  ['Rewrite the whole payment module on a new architecture and add tests for all branches', 'Schreibe das gesamte Zahlungsmodul auf einer neuen Architektur um und füge Tests für alle Zweige hinzu', '请在新架构上重写整个支付模块，并为所有分支添加测试', '支払いモジュール全体を新しいアーキテクチャで書き直して、すべての分岐にテストを追加してください'],
  ['Refactor the auth service', 'Refaktoriere den Auth-Dienst', '重构认证服务', '認証サービスをリファクタリングして'],
  ['Migrate the database to PostgreSQL and update all callers', 'Migriere die Datenbank zu PostgreSQL und aktualisiere alle Aufrufer', '把数据库迁移到 PostgreSQL 并更新所有调用方', 'データベースを PostgreSQL に移行して、すべての呼び出し元を更新して'],
  ['Implement caching for the API', 'Implementiere Caching für die API', '为 API 实现缓存', 'API のキャッシュを実装して'],
  ['Optimize the queries in the report', 'Optimiere die Abfragen im Bericht', '优化报表中的查询', 'レポートのクエリを最適化して'],
  ['Integrate the payment gateway', 'Integriere das Zahlungs-Gateway', '集成支付网关', '決済ゲートウェイを統合して'],
  ['Extract the common logic into a separate module', 'Lagere die gemeinsame Logik in ein eigenes Modul aus', '把公共逻辑抽取到单独的模块中', '共通ロジックを別のモジュールに切り出して'],
  ['Port the project to the new platform', 'Portiere das Projekt auf die neue Plattform', '把项目移植到新平台', 'プロジェクトを新しいプラットフォームに移植して'],
  ['Restructure the entire infrastructure of the build', 'Strukturiere die gesamte Infrastruktur des Builds um', '重组整个构建基础设施', 'ビルドのインフラ全体を再構築して'],
  // deep verbs
  ['Design the architecture of the new notification service', 'Entwirf die Architektur des neuen Benachrichtigungsdienstes', '设计新通知服务的架构', '新しい通知サービスのアーキテクチャを設計して'],
  ['Investigate the cause of the test failures', 'Untersuche die Ursache der Testfehler', '调查测试失败的原因', 'テスト失敗の原因を調査して'],
  ['Analyze the performance of the queries', 'Analysiere die Leistung der Abfragen', '分析查询的性能', 'クエリのパフォーマンスを分析して'],
  ['Run an audit of the security', 'Führe ein Audit der Sicherheit durch', '做一次安全审计', 'セキュリティの監査を行って'],
  ['Find the root cause of the memory leak', 'Finde die Grundursache des Speicherlecks', '找出内存泄漏的根本原因', 'メモリリークの根本原因を見つけて'],
  // lookups
  ['Where is the config?', 'Wo ist die Konfiguration?', '配置文件在哪里？', '設定ファイルはどこですか？'],
  ['Show the list of users', 'Zeige die Liste der Benutzer', '显示用户列表', 'ユーザーの一覧を表示して'],
  ['What is this module?', 'Was ist dieses Modul?', '这个模块是什么？', 'このモジュールは何ですか？'],
  ['How many files are in the src folder?', 'Wie viele Dateien sind im Ordner src?', 'src 文件夹里有多少个文件？', 'src フォルダーにファイルはいくつありますか？'],
  ['Is there a test for the parser?', 'Gibt es einen Test für den Parser?', '解析器有没有测试？', 'パーサーのテストはありますか？'],
  ['Read the README and tell me what it does', 'Lies die README und sag mir, was sie macht', '阅读 README 并告诉我它做什么', 'README を読んで、何をするものか教えて'],
  // ordinary edits
  ['Fix the typo in the README title', 'Korrigiere den Tippfehler im Titel der README', '修正 README 标题中的错别字', 'README のタイトルの誤字を修正して'],
  ['Add a comment to this function', 'Füge dieser Funktion einen Kommentar hinzu', '给这个函数添加注释', 'この関数にコメントを追加して'],
  ['Rename the variable x to y', 'Benenne die Variable x in y um', '把变量 x 重命名为 y', '変数 x の名前を y に変更して'],
  ['Remove the unused import', 'Entferne den unbenutzten Import', '删除未使用的导入', '不要なインポートを削除'],
  ['Write a test for the add function', 'Schreibe einen Test für die Additionsfunktion', '为加法函数编写测试', '加算関数のテストを書いて'],
  ['fix the bug in parser.ts', 'behebe den Fehler in parser.ts', '修复一下 parser.ts 里的错误', 'parser.ts にあるバグを修正してください'],
  // effort: several files, verification
  ['Rewrite ./a.py ./b.py ./c.py and verify the tests', 'Schreibe ./a.py ./b.py ./c.py um und überprüfe die Tests', '重写 ./a.py ./b.py ./c.py 并验证测试', './a.py ./b.py ./c.py を書き直してテストを検証して'],
  ['Implement the login and add tests', 'Implementiere die Anmeldung und füge Tests hinzu', '实现登录功能并添加测试', 'ログイン機能を実装してテストを追加して'],
  // fan-out
  ['1. Add a header\n2. Fix the footer', '1. Füge eine Kopfzeile hinzu\n2. Repariere die Fußzeile', '1. 添加页眉\n2. 修复页脚', '1. ヘッダーを追加\n2. フッターを修正'],
  ['Update the dependencies for each package', 'Aktualisiere die Abhängigkeiten für jedes Paket', '更新每个软件包的依赖项', 'パッケージごとに依存関係を更新して'],
  ['Check the format for every file', 'Prüfe das Format für jede Datei', '检查每个文件的格式', 'ファイルごとに形式を確認して'],
  // follow-ups
  ['yes, continue', 'ja, mach weiter', '好的，继续', 'はい、続けて'],
  ['now the same for the second file', 'jetzt dasselbe für die zweite Datei', '现在对第二个文件做同样的处理', '次は二つ目のファイルも同じように'],
  ['go', 'los', '开始吧', 'やって'],
  ['This does not work', 'Das funktioniert nicht', '这个不行', 'これは動きません'],
]

const LANGUAGES = [
  ['German', 1],
  ['Chinese', 2],
  ['Japanese', 3],
] as const

// The decision, and whether the prompt passes the gate at all.
const view = (prompt: string) => {
  const { row, context } = decide({ prompt, parent: 'opus' }, deps)
  const d = row.decision
  return { outcome: row.outcome, hint: row.outcome_hint, tier: d.tier, model: d.model, effort: d.effort, fanout: d.fanout, injected: context !== null }
}

for (const [language, column] of LANGUAGES) {
  test(`a ${language} prompt is decided like its English translation, on every kind of signal`, () => {
    const different = PAIRS.flatMap(pair => {
      const [a, b] = [view(pair[column]), view(pair[0])]
      return JSON.stringify(a) === JSON.stringify(b) ? [] : [`${pair[column]} -> ${JSON.stringify(a)} but ${pair[0]} -> ${JSON.stringify(b)}`]
    })
    expect(different.join('\n')).toBe('')
  })

  test(`the effort score reads ${language} too`, () => {
    const different = PAIRS.flatMap(pair => (scoreEffort(pair[column])[0] === scoreEffort(pair[0])[0] ? [] : [`${pair[column]}: ${scoreEffort(pair[column])[2]} but ${scoreEffort(pair[0])[2]}`]))
    expect(different.join('\n')).toBe('')
  })
}

test('a short task written without spaces passes the gate, an acknowledgement does not', () => {
  for (const prompt of ['重构认证服务', '删除缓存', '修复这个错误', 'バグを直して', 'テスト追加']) expect([prompt, gate(prompt, deps)[0]]).toEqual([prompt, false])
  for (const prompt of ['好的', '继续', 'はい', '続けて', 'ok', 'run tests', '缓存？？']) expect([prompt, gate(prompt, deps)[0]]).toEqual([prompt, !prompt.endsWith('？')])
})

test('characters stand in for words in Chinese and Japanese only', () => {
  expect(words('Refactor the auth service')).toBe(4)
  expect(words('Перепиши весь модуль платежей')).toBe(4)
  expect(words('Füge Tests hinzu')).toBe(3)
  expect(words('重构认证服务')).toBe(3)
  expect(words('把数据库迁移到 PostgreSQL。')).toBe(5)
})

test('lists, loops and follow-ups are detected, and a verb chain fans out', () => {
  for (const prompt of ['Aktualisiere die Abhängigkeiten für jedes Paket', '更新每个软件包的依赖项', 'パッケージごとに依存関係を更新して']) expect([prompt, detectFanout(prompt)]).toEqual([prompt, [true, 0]])
  for (const prompt of ['Erstelle die Datei, teste sie und dokumentiere das Ergebnis', '创建文件，运行脚本，然后删除缓存', 'ファイルを作成して実行し、そして古いものを削除して']) expect([prompt, detectFanout(prompt)]).toEqual([prompt, [true, 3]])
  for (const prompt of ['ja, mach weiter', '好的，继续', 'はい、続けて']) expect([prompt, isFollowup(prompt)]).toEqual([prompt, true])
})

test('a prompt that points back at earlier turns stays on the session model', () => {
  const prompts = ['Korrigiere die Funktion, wie besprochen, in der README', '请按照之前讨论的方式修改 README 的标题', '前と同じように README のタイトルを修正してください']
  for (const prompt of prompts) expect([prompt, decide({ prompt, parent: 'opus' }, deps).row.outcome_hint]).toEqual([prompt, 'refers_back_inline'])
})

test('English words that look like German ones keep their English reading', () => {
  // "was", "plane", "such", "lies" and "also" are English words; "planned", "refactored" and "tested" are not task verbs here.
  expect(view('was the build broken by the new release')).toEqual(view('did the build get broken by that release'))
  for (const prompt of ['such a nice plane trip to plan', 'lies about the planet and its plants']) expect([prompt, view(prompt).tier]).toEqual([prompt, prompt.startsWith('such') ? 'deep' : 'standard'])
  expect(view('the planned and tested release notes are short').tier).toBe('standard')
  expect(scoreEffort('we refactored and tested nothing today at all')[2]).toBe('effort_score=0 (clearly light)')
  for (const prompt of ['ES modules fail to load in node', 'Los Angeles timezone shows the wrong hour', 'DAS storage is full again', 'Mach number is wrong in the plot', 'ja-JP locale shows the wrong date', 'ja.json has a typo in it']) expect([prompt, isFollowup(prompt)]).toEqual([prompt, false])
  for (const prompt of ['los', 'Das funktioniert nicht', 'mach das', 'ja bitte', 'ja klar doch']) expect([prompt, isFollowup(prompt)]).toEqual([prompt, true])
})

test('Chinese and Japanese words inside other words keep their meaning', () => {
  expect(isFollowup('好像有错，请修复')).toBe(false)
  for (const prompt of ['好的，继续', '好，开始']) expect([prompt, isFollowup(prompt)]).toEqual([prompt, true])
  // A scheduled task, a parse error and an integration test are not a plan, an analysis or an integration.
  expect(classifyHeuristic('删除计划任务表里过期的记录')?.tier).not.toBe('deep')
  expect(classifyHeuristic('解析エラーを修正してください。')?.tier).not.toBe('deep')
  for (const prompt of ['给登录页面添加一个集成测试', 'ログイン画面の統合テストを追加してください']) expect([prompt, classifyHeuristic(prompt)?.tier]).not.toEqual([prompt, 'complex'])
  // A task that only mentions how often or how many is not a lookup.
  for (const prompt of ['このエラーは何度も出るので原因のコードを直してください', '给订单接口添加分页，要考虑有多少用户']) expect([prompt, classifyHeuristic(prompt)?.tier]).toEqual([prompt, 'standard'])
})

test('a label counts only at the start, at the end or on its own line', () => {
  expect(splitLabel('#label=opus fix it')).toEqual(['fix it', 'opus'])
  expect(splitLabel('fix it #label=Sonnet')).toEqual(['fix it', 'sonnet'])
  expect(splitLabel('fix it\n#label=haiku\nplease')).toEqual(['fix it\nplease', 'haiku'])
  for (const text of ['add `#label=opus` to a prompt', 'the tag #label=haiku in the middle', 'ends with "#label=opus"', 'no tag at all']) expect(splitLabel(text)).toEqual([text, null])
})

test('a very long run of spaces is split at once', () => {
  const long = `a${' '.repeat(200000)}b #label=opus tail`
  const started = Date.now()
  splitLabel(long)
  splitLabel(`a${' '.repeat(200000)}b`)
  expect(Date.now() - started).toBeLessThan(500)
})
