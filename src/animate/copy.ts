// The words of the animation workspace, in the page's language (../copy.ts).

import { language } from '../copy'

const zh = {
  workspace: '工作区', figure: '形象', animation: '动画',
  films: '作品', newFilm: '新建', filmName: '作品的名字', untitled: (n: number) => `作品 ${n}`, filmsEmpty: '还没有作品。',
  start: '做一段会唱歌、会说话的片子', startHow: '选一个形象，放一段声音，就会自动排出第一稿。',
  her: '形象', pickHer: '选一个形象', noFigures: '先到「形象」那边打开一个形象包，或者连上站点。', newer: '形象有新的一版', takeNewer: '换到最新',
  siteOf: '站点',
  voice: '人声', voiceHow: '只有说话或唱歌的那条', backing: '伴奏', backingHow: '音乐或音效，嘴不跟它动',
  put: '放入…', swap: '换…', takeOff: '拿掉',
  words: '台词或歌词', wordsPlace: '一句一行。有了它，嘴型更准。', reading: '读音', readingHow: '读错的可以直接改', wordsLanguage: '语言', languages: { ja: '日文', zh: '中文', en: '英文' } as Record<string, string>,
  picture: '背景图', addPicture: '加背景图…', pictureHow: '放在播放头的位置',
  draft: '自动排一稿', draftHow: '按人声的停顿排头、表情和手势。你改过的段不会动。',
  lively: '动多少', livelies: { 0.3: '少', 1: '适中', 1.8: '多' } as Record<number, string>, another: '换一版',
  mouth: '嘴型', fitMouth: '排嘴型', fitting: '正在对嘴型…',
  heardOnly: '没有台词，只按声音排：闭口的音（m、b、p）会漏。', fitted: (n: number) => `排好了 ${n} 个嘴型。`, drafted: '排好了第一稿。',
  rows: { her: '她', head: '头', body: '身体', face: '表情', gaze: '视线', gesture: '手势', light: '光和风', mouth: '嘴', backdrop: '背景', voice: '人声', backing: '伴奏' } as Record<string, string>,
  kinds: {
    'turn-left': '转左', 'turn-right': '转右', up: '抬', down: '低', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '歪左', 'tilt-right': '歪右', nod: '点头', shake: '摇头',
    'lean-left': '倾左', 'lean-right': '倾右', forward: '前倾', back: '后仰', rise: '挺起', sink: '沉下', sway: '摇摆',
    smile: '微笑', angry: '生气', sad: '难过', surprised: '惊讶', blush: '脸红', shut: '闭眼', blink: '眨眼', left: '看左', right: '看右',
    wave: '挥手', point: '指', chest: '捂胸', chin: '托腮', wind: '风',
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', closed: '闭', narrow: 'し', picture: '图', voice: '人声', backing: '伴奏',
  } as Record<string, string>,
  gazeUp: '看上', gazeDown: '看下',
  panel: '右侧面板', moves: '动作', nextVoice: '放入人声，嘴和动作会自动排好', height: '时间轴高度',
  addHere: '加一个动作', addHow: '加在播放头这一刻',
  play: '播放', pause: '暂停', toStart: '回到开头', zoomIn: '放大时间轴', zoomOut: '缩小时间轴',
  getting: '正在准备…', computing: '正在算这一刻…',
  segment: '这一段', remove: '删掉', split: '从播放头切开', locked: '已锁住，换一版也不动。点一下解锁', free: '锁住：换一版时留着它', cut: '切开',
  what: '做什么', amount: '幅度', from: '开始', long: '时长', to: '秒', side: '哪只手', sides: { L: '左', R: '右', both: '两只' } as Record<string, string>, withSide: (name: string, side: string): string => (side === 'both' ? name : `${name}·${side === 'L' ? '左' : '右'}`),
  fadeIn: '进', fadeOut: '出', ease: '快慢', eases: { soft: '柔和', crisp: '干脆', even: '匀速' } as Record<string, string>, times: '次数', then: '结束后', thens: { back: '回去', hold: '保持' } as Record<string, string>, gain: '音量', open: '张开', shape: '嘴型',
  film: '画面', size: '尺寸', sizes: { '1920x1080': '横屏', '1080x1920': '竖屏', '1080x1080': '方形' } as Record<string, string>, fps: '每秒帧数', colour: '底色', stands: '她在画面里', across: '左右', high: '上下', large: '大小', length: '片长', mouthShift: '嘴型前后', mouthShiftHow: '整体提前或推后，毫秒',
  export: '导出 MP4', exportHint: '选导出到哪个文件夹', exporting: (n: number) => `正在导出 ${n}%`, stop: '停止', exported: (path: string) => `已导出：${path}`, exportHow: '别把窗口最小化，会很慢。',
  undone: (what: string) => `撤掉了：${what}`, undoneOf: (who: string, what: string) => `撤掉了 ${who} 的：${what}`,
  labels: { figure: '换形象', voice: '放人声', backing: '放伴奏', picture: '放背景图', draft: '自动排一稿', mouth: '排嘴型', add: '加动作', move: '挪动', change: '改动', remove: '删掉', split: '切开', film: '改画面', words: '改台词', name: '改名', lock: '锁住', undo: '撤销', redo: '重做' } as Record<string, string>,
  lost: (n: number) => `有 ${n} 段读不出来，没有放上来。`, missing: '有素材读不出来。',
  errors: { 'media-kind': '这种文件放不进来。', 'media-missing': '找不到这个文件。', 'media-path': '找不到这个文件。', 'media-large': '这个文件超过 1 GB。', 'not-a-sound': '这个文件不是能读的声音。', 'not-a-picture': '这个文件不是能读的图片。', 'not-a-film': '这个作品读不出来。', 'film-newer': '这个作品是更新版的 Studio 做的，更新以后才能打开。', 'no-encoder': '这台电脑的系统编不出 MP4。', stopped: '已停止导出，没有留下文件。', stuck: '导出卡住了，半分钟没有新的画面。没有留下文件，再试一次。', 'no-voice': '先放入人声。', 'backing-only': '只有伴奏，排不了嘴型。放入单独的人声，或者贴上带时间的歌词（LRC）。', 'figure-not-ready': '形象还没准备好，等她出现在画面上再导出。', busy: '正在导出，等它完成。', 'the film was closed': '作品换了，这一步没有做。', 'media-lost': '时间轴上有素材读不出来，重新放入，或者把那一段删掉再导出。', 'too-long': '这段声音超过 20 分钟，放不进来。', 'no-sound-encoder': '这台电脑的系统编不出带声音的 MP4，更新系统以后再试。' } as Record<string, string>,
  agents: '让 AI 帮忙', agentsHow: '在你用的 AI 那行点复制，放到写着的地方。之后它就能看到这里打开的作品和形象，帮你排动作、对嘴型、导出，也能给她的衣服和饰品换色、脱下、换前后、调怎么动，存成这台电脑上的新版本；它做的每一步你都看得到，也都能撤销。', agentsNot: '它不能删作品和形象，不能动画笔和骨骼，也不能存到站点。',
  agentsWhere: { terminal: '在终端里运行', desktop: '设置 → 开发者 → 编辑配置，放进去后重开它', codex: '放进 ~/.codex/config.toml', cursor: '放进 ~/.cursor/mcp.json' } as Record<string, string>,
  agentsThere: (who: string) => `${who} 已连接`, agentsWorking: (who: string) => `${who} 正在改`, agentsCut: '已断开，AI 现在进不来', agentsCutOff: '断开', agentsLetIn: '重新接上', copy: '复制', copied: '已复制', copyFor: (name: string) => `复制 ${name} 的`,
  dropSound: '松手放成人声', dropPicture: '松手放成背景图', dropFirst: '先新建或打开一个作品',
  timeline: '时间轴', keyStep: '挪一帧（选中的段或播放头）', keyStepFar: '挪十帧',
}
type Words = typeof zh

const ja: Words = {
  workspace: '作業', figure: 'フィギュア', animation: 'アニメ',
  films: '作品', newFilm: '新規', filmName: '作品の名前', untitled: n => `作品 ${n}`, filmsEmpty: '作品はまだありません。',
  start: '歌ったり話したりする動画を作る', startHow: 'フィギュアを選んで音声を入れると、最初の案が自動でできます。',
  her: 'フィギュア', pickHer: 'フィギュアを選ぶ', noFigures: '先に「フィギュア」でパッケージを開くか、サイトに接続してください。', newer: '新しい版があります', takeNewer: '最新にする',
  siteOf: 'サイト',
  voice: '声', voiceHow: '話し声や歌声だけのもの', backing: '伴奏', backingHow: '音楽や効果音。口は動きません',
  put: '入れる…', swap: '替える…', takeOff: '外す',
  words: 'セリフ・歌詞', wordsPlace: '一文を一行に。口の形が正確になります。', reading: '読み', readingHow: '違う所は直せます', wordsLanguage: '言語', languages: { ja: '日本語', zh: '中国語', en: '英語' },
  picture: '背景', addPicture: '背景を追加…', pictureHow: '再生位置に入ります',
  draft: '自動で作る', draftHow: '声の切れ目に合わせて、頭・表情・手を置きます。手で直した所は変わりません。',
  lively: '動きの量', livelies: { 0.3: '控えめ', 1: 'ふつう', 1.8: '多め' }, another: '別の案',
  mouth: '口の形', fitMouth: '口を合わせる', fitting: '口の形を合わせています…',
  heardOnly: 'セリフがないため声だけで合わせます。口を閉じる音（m、b、p）は抜けます。', fitted: n => `口の形を ${n} 個置きました。`, drafted: '最初の案ができました。',
  rows: { her: '彼女', head: '頭', body: '体', face: '表情', gaze: '視線', gesture: '手', light: '光と風', mouth: '口', backdrop: '背景', voice: '声', backing: '伴奏' },
  kinds: {
    'turn-left': '左を向く', 'turn-right': '右を向く', up: '上げる', down: '下げる', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '左に傾げる', 'tilt-right': '右に傾げる', nod: 'うなずく', shake: '首を振る',
    'lean-left': '左に傾く', 'lean-right': '右に傾く', forward: '前かがみ', back: '反る', rise: '伸びる', sink: '沈む', sway: '揺れる',
    smile: '微笑む', angry: '怒る', sad: '悲しむ', surprised: '驚く', blush: '照れる', shut: '目を閉じる', blink: 'まばたき', left: '左を見る', right: '右を見る',
    wave: '手を振る', point: '指さす', chest: '胸に手', chin: '頬杖', wind: '風',
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', closed: '閉', narrow: 'し', picture: '画像', voice: '声', backing: '伴奏',
  },
  gazeUp: '上を見る', gazeDown: '下を見る',
  panel: '右のパネル', moves: '動き', nextVoice: '声を入れると、口と動きが自動でつきます', height: 'タイムラインの高さ',
  addHere: '動きを加える', addHow: '再生位置に入ります',
  play: '再生', pause: '一時停止', toStart: '最初へ', zoomIn: '拡大', zoomOut: '縮小',
  getting: '準備しています…', computing: 'この瞬間を計算しています…',
  segment: 'この区間', remove: '削除', split: '再生位置で分ける', locked: 'ロック中。別の案でも変わりません。押すと解除', free: 'ロック：別の案にしても残す', cut: '分ける',
  what: '動き', amount: '大きさ', from: '開始', long: '長さ', to: '秒', side: 'どちらの手', sides: { L: '左', R: '右', both: '両手' }, withSide: (name, side) => (side === 'both' ? name : `${name}・${side === 'L' ? '左' : '右'}`),
  fadeIn: '入り', fadeOut: '抜け', ease: '緩急', eases: { soft: '柔らかく', crisp: 'きびきび', even: '一定' }, times: '回数', then: '終わったら', thens: { back: '戻る', hold: 'そのまま' }, gain: '音量', open: '開き', shape: '口の形',
  film: '画面', size: 'サイズ', sizes: { '1920x1080': '横', '1080x1920': '縦', '1080x1080': '正方形' }, fps: 'フレーム/秒', colour: '背景色', stands: '画面での位置', across: '左右', high: '上下', large: '大きさ', length: '長さ', mouthShift: '口の前後', mouthShiftHow: '全体を早める・遅らせる（ミリ秒）',
  export: 'MP4 に書き出す', exportHint: '書き出し先のフォルダを選ぶ', exporting: n => `書き出し中 ${n}%`, stop: '中止', exported: path => `書き出しました：${path}`, exportHow: 'ウインドウをしまうと、とても遅くなります。',
  undone: what => `取り消しました：${what}`, undoneOf: (who, what) => `${who} の「${what}」を取り消しました`,
  labels: { figure: 'フィギュア変更', voice: '声を入れる', backing: '伴奏を入れる', picture: '背景を入れる', draft: '自動で作る', mouth: '口を合わせる', add: '動きを追加', move: '移動', change: '変更', remove: '削除', split: '分割', film: '画面の変更', words: 'セリフの変更', name: '名前の変更', lock: 'ロック', undo: '取り消し', redo: 'やり直し' },
  lost: n => `読み込めない区間が ${n} 個あり、置いていません。`, missing: '読み込めない素材があります。',
  errors: { 'media-kind': 'この種類のファイルは入れられません。', 'media-missing': 'ファイルが見つかりません。', 'media-path': 'ファイルが見つかりません。', 'media-large': 'ファイルが 1 GB を超えています。', 'not-a-sound': 'この音声は読み込めません。', 'not-a-picture': 'この画像は読み込めません。', 'not-a-film': 'この作品は読み込めません。', 'film-newer': '新しい版の Studio で作られた作品です。更新すると開けます。', 'no-encoder': 'このパソコンでは MP4 を作れません。', stopped: '書き出しを中止しました。ファイルは残っていません。', stuck: '書き出しが 30 秒進まないため止めました。ファイルは残っていません。もう一度お試しください。', 'no-voice': '先に声を入れてください。', 'backing-only': '伴奏だけでは口を合わせられません。声だけの音声か、時間つきの歌詞（LRC）を入れてください。', 'figure-not-ready': 'フィギュアの準備がまだです。画面に出てから書き出してください。', busy: '書き出し中です。終わるまでお待ちください。', 'the film was closed': '作品が切り替わったため、この操作は行いませんでした。', 'media-lost': 'タイムラインに読み込めない素材があります。入れ直すか、その区間を消してから書き出してください。', 'too-long': '20 分を超える音声は入れられません。', 'no-sound-encoder': 'このパソコンのシステムでは音声つきの MP4 を作れません。システムを更新してからお試しください。' },
  agents: 'AI に手伝ってもらう', agentsHow: 'お使いの AI の行でコピーして、書いてある場所に入れてください。開いている作品を見ながら、動きや口の形を付け、書き出しまで手伝えます。フィギュアの服や飾りの色・着脱・重なり・動きも変えて、このパソコンに新しい版として保存できます。AI のした事はすべて見えて、取り消せます。', agentsNot: '作品やフィギュアを消すこと、ブラシや骨を使うこと、サイトに保存することはできません。',
  agentsWhere: { terminal: 'ターミナルで実行', desktop: '設定 → 開発者 → 構成を編集。入れたら開き直します', codex: '~/.codex/config.toml に入れる', cursor: '~/.cursor/mcp.json に入れる' },
  agentsThere: who => `${who} が接続中`, agentsWorking: who => `${who} が作業中`, agentsCut: '切断しました。AI は入れません', agentsCutOff: '切断', agentsLetIn: 'もう一度つなぐ', copy: 'コピー', copied: 'コピーしました', copyFor: name => `${name} 用をコピー`,
  dropSound: '離すと声として入ります', dropPicture: '離すと背景に入ります', dropFirst: '先に作品を作るか開いてください',
  timeline: 'タイムライン', keyStep: '1 フレーム動かす（選んだ区間か再生位置）', keyStepFar: '10 フレーム動かす',
}

const en: Words = {
  workspace: 'Workspace', figure: 'Figure', animation: 'Animation',
  films: 'Films', newFilm: 'New', filmName: 'Name of the film', untitled: n => `Film ${n}`, filmsEmpty: 'No films yet.',
  start: 'Make a film of her singing or talking', startHow: 'Choose a figure and put in a voice: a first draft is made for you.',
  her: 'Figure', pickHer: 'Choose a figure', noFigures: 'First open a figure package under Figure, or connect a site.', newer: 'There is a newer version', takeNewer: 'Use the latest',
  siteOf: 'Site',
  voice: 'Voice', voiceHow: 'Only the talking or singing', backing: 'Backing', backingHow: 'Music or effects: her mouth does not follow it',
  put: 'Put in…', swap: 'Change…', takeOff: 'Take out',
  words: 'Lines or lyrics', wordsPlace: 'One sentence a line. Her mouth is shaped closer with them.', reading: 'Reading', readingHow: 'Correct what is wrong', wordsLanguage: 'Language', languages: { ja: 'Japanese', zh: 'Chinese', en: 'English' },
  picture: 'Backdrop', addPicture: 'Add a backdrop…', pictureHow: 'Goes in at the playhead',
  draft: 'Make a draft', draftHow: 'Places head, face and hands by the pauses in the voice. What you changed stays.',
  lively: 'How much she moves', livelies: { 0.3: 'A little', 1: 'Some', 1.8: 'A lot' }, another: 'Another',
  mouth: 'Mouth', fitMouth: 'Fit the mouth', fitting: 'Fitting the mouth…',
  heardOnly: 'Without lines it goes by the sound alone: lips shut for m, b and p are missed.', fitted: n => `${n} mouth shapes placed.`, drafted: 'The first draft is made.',
  rows: { her: 'Her', head: 'Head', body: 'Body', face: 'Face', gaze: 'Gaze', gesture: 'Hands', light: 'Light', mouth: 'Mouth', backdrop: 'Backdrop', voice: 'Voice', backing: 'Backing' },
  kinds: {
    'turn-left': 'Turn left', 'turn-right': 'Turn right', up: 'Up', down: 'Down', 'up-left': 'Up left', 'up-right': 'Up right', 'down-left': 'Down left', 'down-right': 'Down right', 'tilt-left': 'Tilt left', 'tilt-right': 'Tilt right', nod: 'Nod', shake: 'Shake',
    'lean-left': 'Lean left', 'lean-right': 'Lean right', forward: 'Forward', back: 'Back', rise: 'Rise', sink: 'Sink', sway: 'Sway',
    smile: 'Smile', angry: 'Angry', sad: 'Sad', surprised: 'Surprised', blush: 'Blush', shut: 'Eyes shut', blink: 'Blink', left: 'Look left', right: 'Look right',
    wave: 'Wave', point: 'Point', chest: 'Hand on chest', chin: 'Chin on hand', wind: 'Wind',
    a: 'A', i: 'I', u: 'U', e: 'E', o: 'O', closed: 'Shut', narrow: 'S', picture: 'Picture', voice: 'Voice', backing: 'Backing',
  },
  gazeUp: 'Look up', gazeDown: 'Look down',
  panel: 'Right panel', moves: 'Moves', nextVoice: 'Put in a voice: her mouth and moves are made to it', height: 'Height of the timeline',
  addHere: 'Add a move', addHow: 'At the playhead',
  play: 'Play', pause: 'Pause', toStart: 'To the start', zoomIn: 'Closer', zoomOut: 'Farther',
  getting: 'Getting ready…', computing: 'Working out this moment…',
  segment: 'This segment', remove: 'Delete', split: 'Cut at the playhead', locked: 'Locked: kept with another draft. Press to unlock', free: 'Lock: keep it with another draft', cut: 'Cut',
  what: 'Move', amount: 'How far', from: 'Start', long: 'Length', to: 's', side: 'Hand', sides: { L: 'Left', R: 'Right', both: 'Both' }, withSide: (name, side) => (side === 'both' ? name : `${name}, ${side === 'L' ? 'left' : 'right'}`),
  fadeIn: 'In', fadeOut: 'Out', ease: 'Pace', eases: { soft: 'Soft', crisp: 'Crisp', even: 'Even' }, times: 'Times', then: 'After it', thens: { back: 'Go back', hold: 'Stay' }, gain: 'Volume', open: 'Open', shape: 'Shape',
  film: 'Picture', size: 'Size', sizes: { '1920x1080': 'Wide', '1080x1920': 'Tall', '1080x1080': 'Square' }, fps: 'Frames a second', colour: 'Ground', stands: 'Her place', across: 'Across', high: 'Up', large: 'Size', length: 'Length', mouthShift: 'Mouth timing', mouthShiftHow: 'All of it earlier or later, ms',
  export: 'Export MP4', exportHint: 'Choose the folder to export to', exporting: n => `Exporting ${n}%`, stop: 'Stop', exported: path => `Exported: ${path}`, exportHow: 'Do not minimise the window: it gets very slow.',
  undone: what => `Undone: ${what}`, undoneOf: (who, what) => `Undone, by ${who}: ${what}`,
  labels: { figure: 'change figure', voice: 'put in voice', backing: 'put in backing', picture: 'put in backdrop', draft: 'make a draft', mouth: 'fit the mouth', add: 'add a move', move: 'move', change: 'change', remove: 'delete', split: 'cut', film: 'change picture', words: 'change lines', name: 'rename', lock: 'lock', undo: 'undo', redo: 'redo' },
  lost: n => `${n} segments could not be read and were left out.`, missing: 'Some media could not be read.',
  errors: { 'media-kind': 'This kind of file cannot be put in.', 'media-missing': 'This file cannot be found.', 'media-path': 'This file cannot be found.', 'media-large': 'This file is larger than 1 GB.', 'not-a-sound': 'This file is no sound that can be read.', 'not-a-picture': 'This file is no picture that can be read.', 'not-a-film': 'This film cannot be read.', 'film-newer': 'This film was made with a newer Studio. Update to open it.', 'no-encoder': 'This computer cannot make an MP4.', stopped: 'Stopped. No file was left.', stuck: 'The export stood still for half a minute and was ended. No file was left; try again.', 'no-voice': 'Put in a voice first.', 'backing-only': 'The mouth cannot be fitted to backing alone. Put in the voice by itself, or lyrics with times (LRC).', 'figure-not-ready': 'The figure is not ready. Export once she is on the screen.', busy: 'An export is going on. Wait for it to finish.', 'the film was closed': 'Another film was opened, so this was not done.', 'media-lost': 'Something on the timeline could not be read. Put it in again, or remove its segment, then export.', 'too-long': 'A sound longer than 20 minutes cannot be put in.', 'no-sound-encoder': 'This computer’s system cannot make an MP4 with sound. Update it and try again.' },
  agents: 'Let an AI help', agentsHow: 'Copy the line of the AI you use, and put it where it says. It can then see the film that is open here, place moves, fit the mouth and export. It can also recolour her clothes and ornaments, take them off, put them in front or behind and set how they move, and save that as a new version on this computer. You see every step it takes, and can undo each.', agentsNot: 'It cannot delete films or figures, use the brush or the bones, nor save to the site.',
  agentsWhere: { terminal: 'Run it in a terminal', desktop: 'Settings → Developer → Edit config; then open it again', codex: 'Goes into ~/.codex/config.toml', cursor: 'Goes into ~/.cursor/mcp.json' },
  agentsThere: who => `${who} is connected`, agentsWorking: who => `${who} is working`, agentsCut: 'Disconnected. No AI can come in', agentsCutOff: 'Disconnect', agentsLetIn: 'Let in again', copy: 'Copy', copied: 'Copied', copyFor: name => `Copy the one for ${name}`,
  dropSound: 'Let go to put it in as the voice', dropPicture: 'Let go to put it in as a backdrop', dropFirst: 'First make or open a film',
  timeline: 'Timeline', keyStep: 'Move a frame (the segment chosen, or the time)', keyStepFar: 'Move ten frames',
}

export const words: Words = { zh, ja, en }[language]

/** What a kind of move is called on its own: up and down are the head's or the eyes'. */
export function kindName(kind: string, part?: string): string {
  if (part === 'gaze' && kind === 'up') return words.gazeUp
  if (part === 'gaze' && kind === 'down') return words.gazeDown
  return words.kinds[kind] ?? kind
}

/** What went wrong, in the page's words where it is something it knows. */
export function said(error: unknown): string | null {
  const text = error instanceof Error ? error.message : String(error)
  return words.errors[text] ?? null
}
