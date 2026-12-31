// The words of the animation workspace, in the page's language (../copy.ts).

import type { Language } from '../copy'
import type { Tried } from '../moves'
import type { Can, Lack, Why } from './figureRun'
import { copy, language, livlivSaid, onLanguage } from '../copy.ts'
import { faceName, nameIn, ownId } from '../livliv/toggles.ts'
import { newerBy } from '../project.ts'

const zh = {
  workspace: '工作区', figure: '形象', livlivAdjust: 'LivLiv 调整', animation: '动画',
  action: '动作', filmsOnly: '成片', actionsEmpty: '暂无动作。请从右侧「预设」中选择。', untitledAction: (n: number) => `动作 ${n}`, writes: '导出格式', writings: { frames: '序列帧', sheet: '精灵表' }, writingsHow: { frames: '每帧一张 PNG', sheet: '全部帧合为一张 PNG，附位置表和 Godot 资源' }, along: '一起导出', alongHow: '尺寸、位置和帧率与当前动作一致。', alone: '仅当前动作', gone: '（已丢失）', pickActions: '选择动作…', ownActions: '自定义', comma: '、', willShrink: (width: number) => `单张图放不下，宽度将缩小到约 ${width}。减少帧数可增大尺寸。`, shrunk: (was: number, width: number) => `。宽度 ${was} 超出单张图上限，已缩小到 ${width}`,
  lines: '对白', linesEmpty: '暂无对白。点击「新建」开始。', untitledLines: (n: number) => `对白 ${n}`, startLines: '批量制作对白', startLinesHow: '选择形象并添加语音，自动生成动作和口型。', nextLines: '添加语音，每个文件为一句',
  lineVoices: '语音', linesHow: '每个文件为一句，导出沿用文件名。同一文件夹中的同名 .txt 作为台词。', linesCount: (n: number, long: string) => `${n} 句，共 ${long}`, putFolder: '选择文件夹…', putFiles: '选择文件…', noText: '无台词',
  lineTexts: '台词', pasteTable: '粘贴台词表…', table: '台词表', tableHow: '从表格复制：一列文件名，一列台词，其他列忽略。没有文件名时，按列表顺序逐行对应。', tableExample: 'greet_01\t早上好。\ngreet_02\t今天也一起吧。', takeTable: '应用', tableTaken: (n: number, astray: number) => `已添加 ${n} 句台词。${astray ? `${astray} 行没有对应的语音。` : ''}`,
  lineText: '台词', lineTextHow: '用于生成口型', lineAgain: '添加同名文件可替换此语音。口型重新生成，手动添加的动作保留，超出新时长的除外。', playLine: '播放此句', lineBefore: '上一句', lineAfter: '下一句', dropLines: '松开以添加对白，每个文件为一句',
  linesTaken: (added: number, again: number, same: number) => [added ? `已添加 ${added} 句` : '', again ? `已更新 ${again} 句` : '', same ? `${same} 句未变` : ''].filter(Boolean).join('，') + '。', linesUnsaid: (n: number) => `${n} 句没有台词，口型仅按声音生成，可能缺少闭口音。`, linesLost: (n: number, names: string) => `${n} 个文件无法读取：${names}`, linesOver: (n: number) => `${n} 句未添加：每份最长 20 分钟，请另建一份。`, linesDrafted: '已重新生成。', noVoices: '没有语音文件。',
  goingOn: (at: number, of: number) => `第 ${at} / ${of} 句…`,
  lineWritings: { cues: '口型表', sheet: '精灵表', frames: '序列帧' } as Record<string, string>, lineWritingsHow: { cues: '每句一个口型时间表，附 8 张口型图，供游戏按表切换。不含动作。', sheet: '每句一张图和位置表，附口型时间表和 Godot 资源。', frames: '每句一个 PNG 文件夹，附口型时间表。' } as Record<string, string>,
  ready: '预设动作', readyHow: '更改后自动保存',
  groups: { idle: '待机（循环）', talk: '说话（循环）', mouth: '口型', face: '表情', look: '朝向' } as Record<string, string>, calm: '平静', talking: '说话', still: '静止',
  readyName: { idle: (kind: string | null) => (kind ? `${kind}待机` : '待机'), talk: (kind: string | null) => (kind ? `${kind}说话` : '说话'), mouth: (kind: string | null) => `口型 ${kind}`, face: (kind: string | null) => kind!, look: (kind: string | null) => `朝向${({ 抬头: '上', 低头: '下' } as Record<string, string>)[kind!] ?? kind!.replace('转', '')}` } as Record<string, (kind: string | null) => string>,
  goes: '结束后', goings: { loop: '循环', once: '停留' }, breaths: '按呼吸周期取值，首尾衔接', width: '宽度', clip: '引擎内名称', clipHow: '小写字母、数字和 -', clipWrong: '仅可使用小写字母、数字和 -。', frames: (n: number) => `共 ${n} 帧`,
  films: '作品', newFilm: '新建', filmName: '作品名称', untitled: (n: number) => `作品 ${n}`, filmsEmpty: '暂无作品。',
  start: '制作唱歌或说话的视频', startHow: '选择形象并添加声音，自动生成初稿。', startAction: '制作游戏动作', startActionHow: '选择形象，从待机开始。',
  her: '形象', pickHer: '选择形象', noFigures: '请先在「形象」中打开形象。', newer: '形象有新版本', takeNewer: '更新',
  openCharacter: '打开其他平台角色', characterFile: (maker: string) => `${maker} 角色`, characterHere: (ending: string) => `打开 .${ending} 文件…`, packageThere: '在「形象」中打开形象', dropCharacter: '松开以打开角色', removeCharacter: (name: string) => `移除「${name}」`, characterCannot: (parts: readonly string[]): string => `此角色不支持：${parts.map(part => zh.rows[part]).join('、')}。`,
  livlivLocal: '本机', livlivMine: '我的', livlivMarket: 'Market', livlivSamples: '精选',
  livlivConnectHow: '连接 LivLiv，使用你的角色', livlivMarketConnectHow: '连接 LivLiv，使用你在 Market 获得的角色',
  livlivEmpty: 'LivLiv 账号中暂无角色。', livlivMarketEmpty: '暂无可在 Studio 使用的 Market 角色。',
  livlivImportOne: (name: string) => `导入「${name}」`, livlivNewer: '有新版', livlivUpdate: '更新', livlivUnavailable: '暂不可下载', livlivMore: '加载更多',
  livlivPlusExpired: '续订后可下载', livlivRemoved: '已下架', livlivRefunded: '已退款',
  livlivOfflineCached: '未连接到 LivLiv，当前显示上次列表。',
  livlivReplaceInFilm: (name: string) => `已更新「${name}」，这部影片换成新版？`, livlivReplaceYes: '换成新版', livlivReplaceNo: '暂不',
  livlivMarketMissing: (name: string) => `角色「${name}」来自 LivLiv Market`,
  livlivMarketDownload: '从 LivLiv 下载', livlivMarketView: '在 LivLiv Market 查看',
  livlivMarketNotOwned: (name: string) => `当前 LivLiv 账号未拥有「${name}」。`,
  livlivMarketRevMissing: (name: string) => `拿不到工程里使用的「${name}」版本，用你手上的版本代替？`,
  livlivMarketUseAvailable: '用现有版本代替',
  faceGroupOwn: '角色自带',
  livlivAccessoriesNone: '无',
  livlivAccessoriesTimed: '时间轴上的配件片段会在播放到对应时段时覆盖这里的初始设置。',
  livlivFeel: '手感', livlivFeelOpen: '展开', livlivFeelClose: '收起', livlivFeelReset: '恢复默认',
  livlivFeels: { hair: '头发', turn: '转头', breath: '呼吸', nod: '点头', gaze: '视线' } as Record<string, string>,
  livlivLightLabel: '角色灯光', whyNot: { unlit: '灯光不影响这部影片中的 LivLiv 角色。', 'no-face': '此角色没有这个自带表情。', 'no-toggle': '此角色没有这个配件。' } as Record<string, string>, livlivLightOn: '打开',
  toggleState: '开关', toggleStates: { on: '戴上', off: '摘下' } as Record<'on' | 'off', string>,
  cast: '角色', shotOf: '对象', inShot: '其他角色', inShotWays: { in: '入镜', out: '不入镜' }, addCast: '添加角色', joinedUnseen: '已添加。当前镜头未拍到此角色，可在「镜头」中调整。', leaveCast: (name: string) => `移除「${name}」`, castHow: '选中后编辑其动作和口型。显示时段在时间轴的出场条上调整。', forward: '前移', backward: '后移', moveTo: (name: string) => `移到「${name}」`, showHere: '从此处出场', showAll: '全程出场', sharedVoice: '与其他角色共用。添加后单独使用。',
  voice: '人声', voiceHow: '仅含说话或歌唱的音轨', backing: '伴奏', backingHow: '音乐，不影响口型', effect: '音效', effectHow: '从播放头处加入，可同时放多条',
  put: '添加…', swap: '更换…', takeOff: '移除',
  words: '台词或歌词', wordsPlace: '每行一句，支持 LRC 和 SRT。用于口型和字幕。', fromFile: '从文件…', reading: '读音', readingHow: '可直接修改', unread: (lines: number, first: string) => `${lines} 句的汉字没有读音，口型会略过：「${first}」`, wordsLanguage: '语言', languages: { ja: '日文', zh: '中文', en: '英文', ko: '韩文' } as Record<string, string>,
  scenes: '代码画面', sceneNew: '新建', sceneOwn: '新画面', sceneSet: '画面设置', sceneNothing: '没有可调项', key: '记录关键帧', keyOff: '删除关键帧', keyUnread: '此项只取开始时的值。', sceneAim: '在画面上选取', sceneGoes: '跟随', sceneGoesNone: '画面', sceneGoesGone: '已移出影片', sceneNone: '无', scenePlace: '位置', sceneToggle: { off: '关', on: '开' }, opacity: '浓度', dim: '压暗', covers: '遮挡角色', coversAs: { none: '无', all: '整张', drawn: '圈选', picture: '图片…' }, coversDraw: '在画面上圈选', coversClear: '清除', contact: '落影', coversHow: '点击加点，按住可描边；点回起点或按回车完成。', lightsHer: '打光', unlit: '未能读取光线。', only: '作用于', onlyAll: '全部角色', blend: '混合', blends: { 'normal': '正常', 'overlay': '叠加', 'soft-light': '柔光', 'screen': '滤色', 'add': '相加', 'multiply': '正片叠底' }, mask: '蒙版', masks: { none: '无', figures: '只在角色上', around: '避开角色', hair: '头发', face: '脸', clothes: '衣服', arms: '手臂', accessories: '饰品', picture: '图片…' }, sceneCode: '代码', sceneShow: '编辑', sceneTake: '应用', sceneAgain: '重新运行',
  kept: '模板', keptKeep: '存为模板', keptDone: '已存为模板', keptTake: '打开…', keptOpen: '打开画面文件', keptGive: '导出文件…', keptWhere: '选择导出位置', keptRemove: '移除', keptBack: '撤销移除', keptBackOf: (name: string) => `撤销移除「${name}」`, keptTaken: (name: string) => `已添加模板「${name}」`, dropScene: '松开以添加模板',
  sceneGroups: { behind: '背景', over: '特效', words: '歌词', camera: '运镜', cut: '转场' }, sceneNames: { flow: '流光', stars: '星空', petals: '花瓣', rain: '夜雨', grid: '网格', rays: '放射', spectrum: '频谱', glints: '光点', sung: '逐字', columns: '竖排', loom: '大字', orbit: '环绕', handheld: '手持', beat: '鼓点', drift: '摇曳', wipe: '色带', film: '胶片', focus: '背景虚化', ground: '地面影子', outline: '描边', cutout: '剪纸', pencil: '铅笔', mirrored: '倒影', clouded: '云中身影', fade: '叠化', dissolve: '溶解', push: '推移', rush: '变焦', glitch: '故障', lids: '眨眼' } as Record<string, string>,
  sceneWrong: (line: number | undefined, message: string) => `${line === undefined ? '' : `第 ${line} 行：`}${message}`, sceneOther: '代码已在别处更改，应用后覆盖该次更改。', sceneTroubles: { slow: '运行时间过长，已停止。', held: '上次窗口异常关闭时正在运行，已暂停。', room: '无法启动，请重试。' } as Record<string, string>,
  picture: '背景', addPicture: '添加背景…', addPictureFront: '添加前景图片或视频', pictureHow: '图片或视频，从播放头处开始', videoLong: (n: number) => `视频 ${n.toFixed(1)} 秒`, videoHow: '循环播放，不含声音', videoInto: '起始位置', overlap: '循环衔接',
  draft: '生成初稿', draftHow: '按人声停顿生成头部、表情、手势和镜头；有伴奏时跟随节拍。手动更改的片段保留。',
  lively: '动作量', livelies: { 0.3: '少', 1: '中', 1.8: '多' } as Record<number, string>, another: '重新生成',
  mouth: '口型', fitMouth: '生成口型', fitting: '正在分析…',
  heardOnly: '没有台词，仅按声音生成，可能缺少闭口音（m、b、p）。', fitted: (n: number, captions: number) => `已生成 ${n} 个口型${captions ? `、${captions} 句字幕` : ''}。`, drafted: '已生成初稿。', space: '', draftedMusic: '已按音乐生成。没有人声，不含口型。',
  beats: '节拍', perMinute: (n: number) => `${n} BPM`, findBeats: '识别节拍', noBeats: '节拍不清晰，动作不跟随。', tickBeats: '播放节拍音（不导出）', inBar: '每小节拍数', barOf: (n: number) => `${n} 拍`,
  mends: { next: '小节后移一拍', half: '偏移半拍', twice: '速度加倍', slower: '速度减半' } as Record<string, string>, mendsHow: { next: '每小节第一拍后移一拍', half: '适用于节拍落在两拍之间', twice: '一拍计为两拍', slower: '两拍计为一拍' } as Record<string, string>,
  heardBeats: (n: number, drafted: boolean) => `已识别节拍：${n} BPM。${drafted ? '点击「重新生成」以应用。' : ''}`,
  addPerformance: '添加表演录像…', performanceHow: '从录像读取头、眼、眉、嘴的动作，仅在本机处理', readingFace: (n: number) => `正在读取 ${n}%`, mouths: { voice: '按人声', own: '按录像' },
  performed: (seconds: number, whole: number, unseen: number) => `已添加 ${seconds.toFixed(1)} 秒表演${whole > seconds + 0.1 ? `（录像共 ${whole.toFixed(1)} 秒）` : ''}。${unseen >= 0.5 ? `其中 ${unseen.toFixed(1)} 秒没有识别到人脸。` : ''}`, readingStopped: '已停止读取。',
  rows: { camera: '镜头', show: '出场', her: '动作', performance: '表演', head: '头部', body: '身体', face: '表情', gaze: '视线', motion: '曲线', gesture: '手势', light: '光和风', wind: '风', toggle: '配件', mouth: '口型', caption: '字幕', front: '前景', backdrop: '背景', voice: '人声', backing: '伴奏', effect: '音效' } as Record<string, string>,
  kinds: {
    'turn-left': '转左', 'turn-right': '转右', up: '抬头', down: '低头', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '头左倾', 'tilt-right': '头右倾', nod: '点头', shake: '摇头',
    curves: '曲线', 'lean-left': '左倾', 'lean-right': '右倾', forward: '前倾', back: '后仰', rise: '挺身', sink: '下沉', sway: '摇摆',
    perk: '雀跃', 'lean-in': '探身', fidget: '扭捏', 'turn-away': '别过脸', blinks: '连眨', droop: '垂头', 'cast-down': '垂眼', huff: '赌气', glare: '瞪视', ponder: '思索', tremble: '发抖', bow: '鞠躬', giggle: '轻笑', 'look-away': '移开视线', 'come-closer': '靠近', 'step-back': '后退', squint: '眯眼', skeptical: '怀疑', gasp: '倒吸气', flinch: '瑟缩', hop: '小跳',
    smile: '微笑', beam: '眯眼笑', laugh: '大笑', angry: '生气', sad: '难过', surprised: '惊讶', blush: '脸红', shut: '闭眼', blink: '眨眼', open: '不眨眼', 'wink-left': '左眼眨', 'wink-right': '右眼眨', 'brow-left': '挑左眉', 'brow-right': '挑右眉', left: '左视', right: '右视',
    wave: '挥手', point: '指向', chest: '抚胸', chin: '托腮', wind: '风',
    a: '啊', i: '衣', u: '乌', e: '诶', o: '哦', closed: '闭', narrow: '丝', picture: '图', video: '视频', code: '画面', voice: '人声', backing: '伴奏',
  } as Record<string, string>,
  gazeUp: '上视', gazeDown: '下视',
  captions: '字幕', captionsHow: '按台词和人声对齐时间', captionsNone: '在「素材」中添加台词或歌词后可自动生成，也可逐句添加。', makeCaptions: '生成字幕', againCaptions: '重新生成', captioned: (n: number) => (n ? `已生成 ${n} 句字幕。` : '未生成字幕：台词与人声不匹配。'), addCaption: '添加字幕', newCaption: '新字幕', noCaptions: '全部移除', captionText: '内容', captionUnder: '译文', captionUnderHow: '小字，位于下方',
  captionsAs: '形式', captionsAre: { plain: '普通字幕', lettering: '动态文字' } as Record<string, string>, direction: '方向', directions: { free: '不限', lyricpv: '文字 PV', kinetic: '动感', wa: '和风', horror: '恐怖', pop: '流行', ballad: '抒情' } as Record<string, string>, design: '设计', takeOf: (n: number) => `第 ${n} 版`, takeBefore: '上一版', takeNext: '下一版',
  letteringPlace: '文字位置', letteringPlaces: { sides: '两侧', behind: '身后', front: '身前' } as Record<string, string>, letteringMuch: '强度', letteringStyle: '样式', asDesigned: '按设计', letteringColours: '配色', asStyled: '恢复', inks: { ground: '底色', text: '文字', accent: '强调' } as Record<string, string>,
  lineTake: '本句设计', strong: '主次', strongs: { usual: '普通', strong: '重点' } as Record<string, string>, lineLayout: '排版',
  text: '文字', addText: '添加文字', newText: '文字', textHow: '可放在画面任意位置，并随时间变化。', captionLook: '样式', captionLooks: { all: '统一', own: '单独' }, weight: '粗细', weights: { usual: '粗', thin: '细', regular: '常规', heavy: '特粗' }, spacing: '字距', back: '底色', align: '对齐', aligns: { left: '左', middle: '中', right: '右' }, alignsDown: { left: '上', middle: '中', right: '下' }, runs: '排列', runsAs: { across: '横排', down: '竖排' }, arrange: '版式', arranges: { block: '成段', rows: '分行', steps: '阶梯', big: '主次', sides: '两侧' }, comes: '出现', comings: { whole: '整句', sung: '随唱' }, over: '前后', overs: { front: '身前', behind: '身后' }, below: '译文位置', belows: { under: '随句', apart: '固定' },
  fonts: { sans: '黑体', serif: '宋体' } as Record<string, string>, font: '字体', edge: '边缘', edges: { outline: '描边', shadow: '阴影', none: '无' } as Record<string, string>, captionAside: '避开脸', captionPlace: '位置', captionPlaceHow: '可在画面上拖动', captionColour: '颜色',
  shots: '镜头', shotHere: '切换为', shotHereHow: '从播放头处开始', shotsHow: '在停顿处切换：声音大时推近，抬手时拉远。', makeShots: '生成镜头', againShots: '重新生成', noShots: '全部移除', shotsMade: (n: number) => (n ? `已生成 ${n} 个镜头。` : '未生成镜头：此画面没有更近的景别。'),
  framings: { whole: '全景', waist: '半身', bust: '胸上', close: '特写' } as Record<string, string>, shotMove: '运镜', shotMoves: { still: '固定', in: '推近', out: '拉远', left: '左移', right: '右移', up: '上移', down: '下移', 'around-left': '左环绕', 'around-right': '右环绕' } as Record<string, string>,
  lean: '倾斜', leanBy: '转动', depth: '纵深', byHand: '手持', onBeat: '节拍',
  aim: '取景', aimHow: '可在画面上拖动、滚轮缩放', nearHow: '可在画面上滚轮缩放', near: '缩放', soft: '放大倍数较高，画面可能模糊。', shotComes: '转场', shotWays: { cut: '切换', pass: '移动' } as Record<string, string>, shotTakes: '用时',
  panel: '右侧面板', tabs: { ready: '预设', source: '素材', moves: '动作', shots: '镜头', captions: '字幕', picture: '画面' }, nextVoice: '添加人声，自动生成口型和动作', height: '时间轴高度',
  addHere: '添加动作', addHow: '点击或拖入时间轴',
  playHere: '从此处播放', lock: '锁定', unlock: '解锁', toBegin: '播放头移至片段开头', wholeLine: '显示全部',
  play: '播放', pause: '暂停', toStart: '回到开头', zoomIn: '放大时间轴', zoomOut: '缩小时间轴',
  getting: '正在准备…', computing: '正在计算画面…',
  picked: (n: number) => `已选择 ${n} 个片段`, pickedHow: '拖动其中一个可整体移动', pickAll: '全选', pickSome: '框选片段', pickMore: '添加或移出选择', pan: '平移', panAlong: '左右平移', dragEmpty: '在空白处拖动', dragRight: '按住右键拖动', click: '点击',
  copySome: '拷贝', cutOut: '剪切', paste: '粘贴', duplicate: '再制', pickAfter: '选择此后的片段', pickTime: '选取时段', dragRuler: '拖动标尺', timeSpan: '时段', insertTime: '插入空白', insertTimeTip: '在起点插入等长的空白，之后的内容后移', removeTime: '删除时段', removeTimeTip: '删除此时段的全部内容，之后的内容前移', playSpan: '播放时段', pasteNone: '粘贴位置超出影片结尾。', pasteLeft: (n: number) => `${n} 个片段无法粘贴，已略过。`,
  segment: '片段', remove: '删除', split: '在播放头处分割', locked: '已锁定，重新生成时保留。点击解锁', free: '锁定：重新生成时保留', cut: '分割',
  what: '动作', amount: '幅度', from: '开始', long: '时长', to: '秒', side: '左右手', sides: { L: '左', R: '右', both: '双手' } as Record<string, string>, withSide: (name: string, side: string): string => (side === 'both' ? name : `${name}·${side === 'L' ? '左' : '右'}`),
  enter: '入场', leave: '退场', passages: { cut: '直接', fade: '渐入', fadeOut: '渐出', left: '左侧', right: '右侧', below: '下方', above: '上方', pop: '弹出' } as Record<string, string>, playPassage: '播放', playNamed: (what: string) => `播放${what}`,
  moveGroups: { common: '通用' }, wayName: '方向', notHers: '此形象没有这个动作',
  motionOf: '控制项', controlNot: '此形象没有对应的部分', controlGroups: { head: '头部', body: '身体', arms: '手臂', gaze: '眼睛', face: '表情', mouth: '嘴', hair: '头发' } as Record<string, string>, controls: { turn: '左右转', up: '抬头低头', tilt: '歪头', lean: '左右倾', bend: '前后倾', rise: '起伏', lookX: '左右看', lookY: '上下看', lidLeft: '左眼睁开', lidRight: '右眼睁开', wide: '睁大', smile: '眼睛笑', lips: '嘴角', brows: '眉毛', browLeft: '左眉', browRight: '右眉', blush: '脸红', torso: '转身', follow: '随头转身', armsOut: '双臂张开', armsAside: '双臂左右', armLeft: '左臂抬起', armRight: '右臂抬起', iris: '瞳孔大小', shutLeft: '左闭眼大小', shutRight: '右闭眼大小', shutUp: '闭眼高低', shutTilt: '闭眼角度', browsTilt: '双眉角度', browLeftTilt: '左眉角度', browRightTilt: '右眉角度', open: '张嘴', mouthSize: '嘴大小', mouthUp: '嘴高低', mouthTilt: '嘴角度', bangsLeft: '左刘海', bangsMiddle: '中刘海', bangsRight: '右刘海', frontSway: '前发摆幅', frontSoft: '前发柔软', backSway: '后发摆幅', backSoft: '后发柔软' } as Record<string, string>,
  fadeIn: '渐入', fadeOut: '渐出', ease: '缓动', eases: { soft: '柔和', crisp: '利落', even: '匀速' } as Record<string, string>, curve: '缓动曲线', curvePoint: (n: number) => `控制点 ${n}`, course: '时间', times: '次数', waving: '速度', then: '结束后', thens: { back: '复位', hold: '保持' } as Record<string, string>, joining: '同部位动作', joinings: { over: '接替', together: '叠加' } as Record<string, string>, cutTo: '直接到位', cutTos: { none: '无', in: '开头', out: '结尾', both: '两端' } as Record<string, string>, gain: '音量', open: '张开', shape: '口型',
  size: '尺寸', sizes: { '1920x1080': '横屏', '1080x1920': '竖屏', '1080x1080': '方形' } as Record<string, string>, fps: '帧率', filmFps: (fps: number) => `作品为 ${fps} 帧/秒`, colour: '背景色', fades: '开头和结尾', fadeColour: '渐变颜色', stands: '形象位置', standsUsual: '恢复默认', across: '左右', high: '上下', large: '大小', angle: '旋转', flip: '镜像', lies: '范围', liesAs: { fill: '铺满画面', free: '自由摆放' } as Record<string, string>, placing: '摆放', length: '片长', mouthSize: '口型幅度', mouthShift: '口型偏移', mouthShiftHow: '整体提前或延后（毫秒）',
  fileName: '文件名', filing: { open: (n: number) => `正在打开 ${n}%`, save: (n: number) => `正在保存 ${n}%` }, openStopped: '已停止打开。', saveStopped: '已停止保存，未生成文件。', openFilm: '打开…', saveFilm: '保存为工程文件…', dropFilm: '松开以打开作品', filmFile: '含形象、声音、图片和视频，可在其他电脑上继续编辑。', exportWhats: { film: '影片', sound: '声音', picture: '当前画面', sheet: '逐帧拼图', cuts: '切点对照', file: '工程文件' } as Record<string, string>, until: '结束', everyFrames: '每几帧一格', sheetsAre: (cells: number, sheets: number) => `${cells} 格 · ${sheets} 张`, cutsAre: (cuts: number, beside: number) => `${cuts} 处切换，前后各 ${beside} 帧`, noCuts: '影片中没有切换。', folderName: '文件夹名', clarity: '清晰度', quality: '画质', qualities: { small: '小文件', standard: '标准', high: '高' }, atMost: (n: number) => `最大约 ${n} MB`, withSound: '包含声音', exportHint: '选择导出文件夹', exporting: (n: number) => `正在导出 ${n}%`, stop: '停止', exported: (path: string) => `已导出：${path}`, exportHow: '请勿最小化窗口，否则导出会变慢。',
  undone: (what: string) => `已撤销：${what}`, undoneOf: (who: string, what: string) => `已撤销 ${who} 的更改：${what}`,
  plan: '方案', planNow: '当前', planSeen: '预览内容', planTake: '放入此段', planChanged: '影片此段已有更改，默认不放入', planSay: '修改意见', planSayOf: (part: string) => `${part} 的修改意见`, planUnsay: '删除意见',
  planAway: '不采用', planIn: '放入', planTaken: '方案已放入时间轴',
  labels: { paste: '粘贴', duplicate: '再制', 'cut-out': '剪切', 'insert-time': '插入空白', 'remove-time': '删除时段', 'plan-part': '更改方案', lean: '更改倾斜', depth: '更改纵深', alone: '更改入镜角色', hand: '更改手持', beat: '更改节拍', 'plan-away': '不采用方案', 'plan-in': '放入方案', performance: '添加表演', join: '添加角色', leave: '移除角色', cast: '更改角色', figure: '更换形象', voice: '添加人声', backing: '添加伴奏', effect: '添加音效', picture: '添加背景', scene: '更换代码画面', code: '更改代码', draft: '生成初稿', mouth: '生成口型', captions: '生成字幕', caption: '更改字幕', shots: '生成镜头', shot: '更改镜头', beats: '更改节拍', add: '添加动作', move: '移动', change: '更改', remove: '删除', split: '分割', film: '更改画面', words: '更改台词', name: '重命名', lock: '锁定', undo: '撤销', redo: '重做' } as Record<string, string>,
  lost: (n: number) => `${n} 个片段无法读取，未载入。`, missing: '部分素材无法读取。',
  errors: { filing: '其他作品文件正在打开或保存，请稍候。', 'scene-not-one': '此文件不是画面文件。', 'scene-newer': '此画面需要更新版本的 Studio。', 'scene-large': '画面文件过大。', 'scene-stopped': '有代码画面无法运行，未生成文件。请修正或删除后重试。', 'figure-left': '该角色已移除，未添加表演。', 'livliv-not-one': '此文件不是 LivLiv 角色。', 'livliv-newer': '此角色需要更新版本的 Studio。', 'livliv-large': '角色文件过大，无法打开。', 'livliv-broken': '角色文件已损坏。', 'livliv-used': '有作品正在使用此角色，无法移除。', 'livliv-action': '此角色仅可用于动画，不可用于动作。', 'catchlight-not-one': '此文件不是 Catchlight 角色。', 'catchlight-older': '此角色文件格式过旧，请用新版 Catchlight 重新保存。', 'catchlight-newer': '此角色需要更新版本的 Studio。', 'catchlight-large': '角色文件过大，无法打开。', 'catchlight-broken': '角色文件已损坏，或无法读取。', 'catchlight-still': '此角色没有可用于动画的控制项，无法做动作。', 'figure-lost': '显卡中断，画面无法继续。请重新打开作品。', 'no-face': '录像中没有清晰的人脸。', 'performance-long': '录像超过 10 分钟。', 'face-reader': '读取程序无法启动，请重启 Studio 后重试。', 'reading-busy': '正在读取另一段录像，请等待完成。', 'action-lost': '同时导出的动作中有一个已丢失或无法读取。请在「选择动作…」中重新选择。', 'sheet-full': '帧数过多，单张图放不下。请降低帧率或缩短时长。', 'words-long': '文件过大，不是台词或歌词。', 'media-kind': '不支持此类文件。', 'media-missing': '找不到文件。', 'media-path': '找不到文件。', 'media-large': '文件超过 1 GB。', 'not-a-sound': '无法读取此音频。', 'not-a-picture': '无法读取此图片。', 'not-a-video': '无法读取此视频。请转换为 H.264 MP4。', 'film-not-one': '此文件不是作品文件。', 'film-large': '作品文件过大。', 'film-broken': '作品文件不完整。', 'figure-not-here': '此电脑上没有这部作品的形象。请选择其他形象，或先添加该形象。', 'not-a-film': '无法读取此作品。', 'film-newer': '此作品由更新版本的 Studio 创建，请更新后打开。', 'no-sound': '影片中没有声音。', 'no-encoder': '此系统无法编码 MP4。', stopped: '已停止导出，未生成文件。', stuck: '导出超过 30 秒无进展，已停止，未生成文件。请重试。', 'no-voice': '请先添加人声。', 'backing-only': '仅有伴奏，无法生成口型。请添加单独的人声或带时间的歌词（LRC）。', 'figure-not-ready': '形象尚未就绪，请在画面显示后导出。', busy: '正在导出，请等待完成。', 'the film was closed': '已切换作品，操作未执行。', 'the figure was deleted': '形象已删除，操作未执行。', 'media-lost': '时间轴中有素材无法读取。请重新添加，或删除该片段后重试。', 'no-lines': '请先添加语音。', 'lines-busy': '正在添加语音，请等待完成。', 'table-astray': '无法对应：表中没有这些语音的文件名，行数与句数也不同。', 'too-long': '声音超过 20 分钟，无法添加。', 'no-sound-encoder': '此系统无法编码含声音的 MP4，请更新系统后重试。' } as Record<string, string>,
  agents: 'AI 协作', agentsHow: '将说明粘贴给能操作文件或终端的 AI，由其自行接入。接入后可查看和编辑当前作品与形象，每步操作均可见。', agentsAsk: '复制给 AI 的说明', agentsManual: '手动添加', agentsNot: '删除形象和使用重绘服务须经你确认。AI 无法删除作品。',
  agentsWhere: { terminal: '在终端中运行', desktop: '设置 → 开发者 → 编辑配置，添加后重新启动', codex: '添加到 ~/.codex/config.toml', cursor: '添加到 ~/.cursor/mcp.json' } as Record<string, string>,
  agentsWords: (server: string, program: string, setups: string) => `请将 Charamove Studio 接入你自己。它是本机的 2.5D 角色编辑器，通过 MCP（stdio）供 AI 查看和编辑角色与动画。

服务器名：${server}
启动命令：${program}
参数：--mcp

从下列方式中选择你所属的程序；不在其中时，按该程序自己的 MCP 配置方式添加：

${setups}

要求：
1. 写入前先查看现有的 MCP 配置，保留已有内容。
2. 只添加 ${server} 这一项；已有同名项时只更新该项。不改动其他配置。
3. 完成后告诉我改了哪里，以及是否需要重新启动。
4. 接入后调用工具 get_project，确认已连接。Charamove Studio 须处于打开状态。
`,
  agentsThere: (who: string) => `${who} 已连接`, agentsWorking: (who: string) => `${who} 正在编辑`, agentsCut: '已断开，AI 无法访问', agentsCutOff: '断开', agentsLetIn: '重新连接', copy: '复制', copied: '已复制', copyFor: (name: string) => `复制 ${name} 配置`,
  dropSound: '松开以添加为人声', dropEffect: '松开以添加为音效', dropBacking: '松开以添加为伴奏', dropFront: '松开以添加为前景', dropPicture: '松开以添加为背景', dropFirst: '请先新建或打开作品',
  timeline: '时间轴', keyStep: '移动一帧（选中片段或播放头）', keyStepFar: '移动十帧',
}
type Words = typeof zh

const ja: Words = {
  workspace: 'ワークスペース', figure: 'フィギュア', livlivAdjust: 'LivLiv 調整', animation: 'アニメ',
  action: 'アクション', filmsOnly: '動画', actionsEmpty: 'アクションはありません。右の「プリセット」から選択してください。', untitledAction: n => `アクション ${n}`, writes: '書き出し形式', writings: { frames: '連番画像', sheet: 'シート' }, writingsHow: { frames: '1 フレームにつき PNG 1 枚', sheet: '全フレームを 1 枚の PNG に。位置表と Godot リソースつき' }, along: 'まとめて書き出す', alongHow: 'サイズ・位置・フレームレートは現在のアクションに合わせます。', alone: '現在のみ', gone: '（見つかりません）', pickActions: '選択…', ownActions: 'カスタム', comma: '、', willShrink: width => `1 枚に収まらないため、幅を約 ${width} に縮小します。フレームを減らすと大きくできます。`, shrunk: (was, width) => `。幅 ${was} では 1 枚に収まらず、${width} に縮小しました`,
  lines: '台詞', linesEmpty: '台詞はありません。「新規」から作成します。', untitledLines: n => `台詞 ${n}`, startLines: '台詞をまとめて作成', startLinesHow: 'フィギュアを選択して音声を追加すると、動きと口形を自動生成します。', nextLines: '音声を追加（1 ファイル＝1 件）',
  lineVoices: '音声', linesHow: '1 ファイルが 1 件です。書き出しもファイル名に従います。同じフォルダにある同名の .txt を台詞として使用します。', linesCount: (n, long) => `${n} 件、計 ${long}`, putFolder: 'フォルダを選択…', putFiles: 'ファイルを選択…', noText: '台詞なし',
  lineTexts: '台詞', pasteTable: '台詞表を貼り付け…', table: '台詞表', tableHow: '表からコピー：ファイル名の列と台詞の列。ほかの列は無視します。ファイル名がない場合は、一覧の順に対応させます。', tableExample: 'greet_01\tおはよう。\ngreet_02\t今日も一緒に行こう。', takeTable: '適用', tableTaken: (n, astray) => `${n} 件の台詞を追加しました。${astray ? `${astray} 行は対応する音声がありません。` : ''}`,
  lineText: '台詞', lineTextHow: '口形の生成に使用', lineAgain: '同名ファイルの追加で音声を差し替えます。口形は再生成し、手動の動きは新しい長さの範囲で残ります。', playLine: 'この台詞だけ再生', lineBefore: '前へ', lineAfter: '次へ', dropLines: '離して台詞を追加（1 ファイル＝1 件）',
  linesTaken: (added, again, same) => [added ? `${added} 件を追加` : '', again ? `${again} 件を更新` : '', same ? `${same} 件は変更なし` : ''].filter(Boolean).join('、') + '。', linesUnsaid: n => `${n} 件は台詞がなく、声のみで口形を生成しました。閉口音が抜ける場合があります。`, linesLost: (n, names) => `${n} 件のファイルを読み込めません：${names}`, linesOver: n => `${n} 件は未追加です。上限は 20 分です。別に作成してください。`, linesDrafted: '再生成しました。', noVoices: '音声ファイルがありません。',
  goingOn: (at, of) => `${at} / ${of} 件目…`,
  lineWritings: { cues: '口形表', sheet: 'シート', frames: '連番画像' }, lineWritingsHow: { cues: '台詞ごとの口形タイムシートと口形画像 8 枚。ゲーム側で切り替えます。動きは含みません。', sheet: '台詞ごとに画像 1 枚と位置表。口形タイムシートと Godot リソースつき。', frames: '台詞ごとに PNG フォルダ。口形タイムシートつき。' },
  ready: 'プリセット', readyHow: '変更すると自動保存',
  groups: { idle: '待機（ループ）', talk: '会話（ループ）', mouth: '口形', face: '表情', look: '向き' }, calm: '標準', talking: '会話', still: '静止',
  readyName: { idle: kind => (kind ? `待機・${kind}` : '待機'), talk: kind => (kind ? `会話・${kind}` : '会話'), mouth: kind => `口形・${kind}`, face: kind => kind!, look: kind => `向き・${kind}` },
  goes: '終了後', goings: { loop: 'ループ', once: '停止' }, breaths: '呼吸の周期に合わせ、継ぎ目をなくします', width: '幅', clip: 'エンジン内の名前', clipHow: '英小文字・数字・-', clipWrong: '英小文字・数字・- のみ使用できます。', frames: n => `全 ${n} フレーム`,
  films: '作品', newFilm: '新規', filmName: '作品名', untitled: n => `作品 ${n}`, filmsEmpty: '作品はありません。',
  start: '歌や会話の動画を作成', startHow: 'フィギュアを選択して音声を追加すると、初稿を自動生成します。', startAction: 'ゲーム用アクションを作成', startActionHow: 'フィギュアを選択し、待機から始めます。',
  her: 'フィギュア', pickHer: 'フィギュアを選択', noFigures: '先に「フィギュア」でフィギュアを開いてください。', newer: '新しい版があります', takeNewer: '更新',
  openCharacter: '他のプラットフォームのキャラクターを開く', characterFile: maker => `${maker} キャラクター`, characterHere: ending => `.${ending} ファイルを開く…`, packageThere: '「フィギュア」でフィギュアを開く', dropCharacter: '離してキャラクターを開く', removeCharacter: name => `「${name}」を取り除く`, characterCannot: parts => `このキャラクターは${parts.map(part => ja.rows[part]).join('、')}に対応していません。`,
  livlivLocal: '保存済み', livlivMine: 'マイキャラ', livlivMarket: 'Market', livlivSamples: 'おすすめ',
  livlivConnectHow: 'LivLiv に接続して、自分のキャラクターを使う', livlivMarketConnectHow: 'LivLiv に接続して、Market のキャラクターを使う',
  livlivEmpty: 'LivLiv アカウントにキャラクターがありません。', livlivMarketEmpty: 'Studio で使える Market キャラクターがありません。',
  livlivImportOne: name => `「${name}」を取り込む`, livlivNewer: '新版あり', livlivUpdate: '更新', livlivUnavailable: 'ダウンロード不可', livlivMore: 'もっと読み込む',
  livlivPlusExpired: '再加入でダウンロード可', livlivRemoved: '公開停止', livlivRefunded: '返金済み',
  livlivOfflineCached: 'LivLiv に接続できないため、前回のリストを表示しています。',
  livlivReplaceInFilm: name => `「${name}」を更新しました。この作品でも新版に差し替えますか？`, livlivReplaceYes: '新版に差し替える', livlivReplaceNo: 'そのまま',
  livlivMarketMissing: name => `キャラクター「${name}」は LivLiv Market の作品です`,
  livlivMarketDownload: 'LivLiv からダウンロード', livlivMarketView: 'LivLiv Market で見る',
  livlivMarketNotOwned: name => `現在の LivLiv アカウントには「${name}」がありません。`,
  livlivMarketRevMissing: name => `プロジェクトで使われた「${name}」の版を取得できません。お持ちの版で代用しますか？`,
  livlivMarketUseAvailable: '手元の版で代用',
  faceGroupOwn: '固有',
  livlivAccessoriesNone: 'なし',
  livlivAccessoriesTimed: 'タイムライン上のパーツ区間は、その時間帯の再生中にここの初期設定を上書きします。',
  livlivFeel: '動きの調整', livlivFeelOpen: '開く', livlivFeelClose: '閉じる', livlivFeelReset: '元に戻す',
  livlivFeels: { hair: '髪', turn: '首の向き', breath: '呼吸', nod: 'うなずき', gaze: '視線' },
  livlivLightLabel: 'キャラクター照明', whyNot: { unlit: 'この作品では、光は LivLiv キャラクターに当たりません。', 'no-face': 'このキャラクターにはこの固有表情がありません。', 'no-toggle': 'このキャラクターにはこのパーツがありません。' }, livlivLightOn: '有効にする',
  toggleState: '切り替え', toggleStates: { on: '付ける', off: '外す' },
  cast: 'キャラクター', shotOf: '対象', inShot: 'ほかのキャラクター', inShotWays: { in: '映す', out: '映さない' }, addCast: 'キャラクターを追加', joinedUnseen: '追加しました。今のカットには映っていません。「カメラ」で調整できます。', leaveCast: name => `「${name}」を外す`, castHow: '選択して動きと口形を編集します。表示する時間はタイムラインの登場バーで調整します。', forward: '前へ', backward: '後ろへ', moveTo: name => `「${name}」へ移す`, showHere: 'ここから登場', showAll: '全編で登場', sharedVoice: '他のキャラクターと共用中。追加すると専用になります。',
  voice: '声', voiceHow: '会話や歌声のみの音源', backing: '伴奏', backingHow: '音楽。口形には影響しません', effect: '効果音', effectHow: '再生位置に追加。複数を重ねられます',
  put: '追加…', swap: '変更…', takeOff: '削除',
  words: '台詞・歌詞', wordsPlace: '1 行に 1 文。LRC、SRT に対応。口形と字幕に使用します。', fromFile: 'ファイルから…', reading: '読み', readingHow: '直接修正できます', unread: (lines: number, first: string) => `${lines} 行に読みのない漢字があり、口形に反映されません：「${first}」`, wordsLanguage: '言語', languages: { ja: '日本語', zh: '中国語', en: '英語', ko: '韓国語' },
  scenes: 'コード映像', sceneNew: '新規', sceneOwn: '新しい映像', sceneSet: '映像の設定', sceneNothing: '設定項目なし', key: 'キーフレームを追加', keyOff: 'キーフレームを削除', keyUnread: '開始時の値だけが使われます。', sceneAim: '画面上で指定', sceneGoes: '追従', sceneGoesNone: '画面', sceneGoesGone: '作品にいません', sceneNone: 'なし', scenePlace: '位置', sceneToggle: { off: 'オフ', on: 'オン' }, opacity: '濃さ', dim: '暗さ', covers: 'キャラクターより手前', coversAs: { none: 'なし', all: '全体', drawn: '範囲を指定', picture: '画像…' }, coversDraw: '画面上で囲む', coversClear: 'クリア', contact: '落ちる影', coversHow: 'クリックで点を追加、ドラッグでなぞる。始点をクリックするか Enter で完了。', lightsHer: '照明', unlit: '光を読み取れませんでした。', only: '対象', onlyAll: 'すべてのキャラクター', blend: '描画モード', blends: { 'normal': '通常', 'overlay': 'オーバーレイ', 'soft-light': 'ソフトライト', 'screen': 'スクリーン', 'add': '加算', 'multiply': '乗算' }, mask: 'マスク', masks: { none: 'なし', figures: 'キャラクターのみ', around: 'キャラクター以外', hair: '髪', face: '顔', clothes: '服', arms: '腕', accessories: 'アクセサリー', picture: '画像…' }, sceneCode: 'コード', sceneShow: '編集', sceneTake: '適用', sceneAgain: '再実行',
  kept: 'テンプレート', keptKeep: 'テンプレート保存', keptDone: '保存済み', keptTake: '開く…', keptOpen: 'コード映像のファイルを開く', keptGive: 'ファイルに書き出す…', keptWhere: '書き出し先を選択', keptRemove: '取り除く', keptBack: '元に戻す', keptBackOf: name => `「${name}」を元に戻す`, keptTaken: name => `テンプレート「${name}」を追加しました`, dropScene: '離してテンプレートに追加',
  sceneGroups: { behind: '背景', over: 'エフェクト', words: '歌詞', camera: 'カメラワーク', cut: 'トランジション' }, sceneNames: { flow: '流光', stars: '星空', petals: '花びら', rain: '夜の雨', grid: 'グリッド', rays: '放射', spectrum: 'スペクトル', glints: '光の粒', sung: '一文字ずつ', columns: '縦書き', loom: '大きな文字', orbit: 'リング', handheld: '手持ち', beat: 'ビート', drift: 'ゆらぎ', wipe: '色の帯', film: 'フィルム', focus: '背景ぼかし', ground: '地面の影', outline: '縁取り', cutout: '切り紙', pencil: '鉛筆', mirrored: '映り込み', clouded: '雲の中', fade: 'クロスフェード', dissolve: 'ディゾルブ', push: 'プッシュ', rush: 'ズーム', glitch: 'グリッチ', lids: 'まばたき' },
  sceneWrong: (line, message) => `${line === undefined ? '' : `${line} 行目：`}${message}`, sceneOther: 'コードは別の場所で変更されました。適用すると上書きします。', sceneTroubles: { slow: '時間がかかりすぎるため停止しました。', held: '前回ウィンドウが異常終了したときに実行中だったため、停止しています。', room: '開始できません。再試行してください。' },
  picture: '背景', addPicture: '背景を追加…', addPictureFront: '前景に画像・動画を追加', pictureHow: '画像または動画。再生位置から開始', videoLong: n => `動画 ${n.toFixed(1)} 秒`, videoHow: 'ループ再生、音声なし', videoInto: '開始位置', overlap: 'ループのつなぎ',
  draft: '初稿を生成', draftHow: '声の切れ目に合わせて頭・表情・手・カメラを生成。伴奏があれば拍に合わせます。手動で変更した区間は保持します。',
  lively: '動きの量', livelies: { 0.3: '少', 1: '中', 1.8: '多' }, another: '再生成',
  mouth: '口形', fitMouth: '口形を生成', fitting: '解析中…',
  heardOnly: '台詞がないため、声のみで生成します。閉口音（m、b、p）が抜ける場合があります。', fitted: (n, captions) => `口形 ${n} 個${captions ? `、字幕 ${captions} 行` : ''}を生成しました。`, drafted: '初稿を生成しました。', space: '', draftedMusic: '音楽に合わせて生成しました。声がないため、口形は含みません。',
  beats: '拍', perMinute: n => `${n} BPM`, findBeats: '拍を検出', noBeats: '拍が不明瞭なため、動きは合わせません。', tickBeats: '拍の音を再生（書き出しには含みません）', inBar: '1小節の拍数', barOf: n => `${n} 拍子`,
  mends: { next: '小節を1拍後ろへ', half: '半拍ずらす', twice: '2倍', slower: '半分' }, mendsHow: { next: '小節の1拍目を1拍後ろへ移動', half: '検出した拍が拍の中間にある場合', twice: '1拍を2拍として数える', slower: '2拍を1拍として数える' },
  heardBeats: (n, drafted) => `拍を検出：${n} BPM。${drafted ? '「再生成」で反映します。' : ''}`,
  addPerformance: '演技の動画を追加…', performanceHow: '動画から頭・目・眉・口の動きを読み取ります。処理はこのパソコン内のみ', readingFace: n => `読み取り中 ${n}%`, mouths: { voice: '声に合わせる', own: '動画に合わせる' },
  performed: (seconds, whole, unseen) => `${seconds.toFixed(1)} 秒の演技を追加しました${whole > seconds + 0.1 ? `（動画は ${whole.toFixed(1)} 秒）` : ''}。${unseen >= 0.5 ? `うち ${unseen.toFixed(1)} 秒は顔を検出できませんでした。` : ''}`, readingStopped: '読み取りを中止しました。',
  rows: { camera: 'カメラ', show: '登場', her: '動き', performance: '演技', head: '頭', body: '体', face: '表情', gaze: '視線', motion: 'カーブ', gesture: '手', light: '光と風', wind: '風', toggle: 'パーツ', mouth: '口形', caption: '字幕', front: '前景', backdrop: '背景', voice: '声', backing: '伴奏', effect: '効果音' },
  kinds: {
    'turn-left': '左向き', 'turn-right': '右向き', up: '上向き', down: '下向き', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '左に傾げる', 'tilt-right': '右に傾げる', nod: 'うなずき', shake: '首振り',
    curves: 'カーブ', 'lean-left': '左傾き', 'lean-right': '右傾き', forward: '前傾', back: '後傾', rise: '伸び', sink: '沈み', sway: '揺れ',
    perk: 'うきうき', 'lean-in': 'のぞき込む', fidget: 'もじもじ', 'turn-away': '顔を背ける', blinks: 'ぱちぱち', droop: 'うなだれる', 'cast-down': '目を伏せる', huff: 'ぷいっ', glare: 'にらむ', ponder: '考え込む', tremble: '震える', bow: 'お辞儀', giggle: 'くすくす', 'look-away': '目をそらす', 'come-closer': '近づく', 'step-back': '後ずさる', squint: '目を細める', skeptical: '疑う', gasp: '息をのむ', flinch: 'すくむ', hop: '跳ねる',
    smile: '微笑み', beam: 'にっこり', laugh: '大笑い', angry: '怒り', sad: '悲しみ', surprised: '驚き', blush: '照れ', shut: '閉眼', blink: 'まばたき', open: 'まばたきなし', 'wink-left': '左ウインク', 'wink-right': '右ウインク', 'brow-left': '左眉上げ', 'brow-right': '右眉上げ', left: '左を見る', right: '右を見る',
    wave: '手を振る', point: '指さし', chest: '胸に手', chin: '頬杖', wind: '風',
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', closed: '閉', narrow: 'し', picture: '画像', video: '動画', code: '映像', voice: '声', backing: '伴奏',
  },
  gazeUp: '上を見る', gazeDown: '下を見る',
  captions: '字幕', captionsHow: '台詞と声に時間を合わせます', captionsNone: '「素材」に台詞や歌詞を追加すると自動生成できます。1 行ずつの追加も可能です。', makeCaptions: '字幕を生成', againCaptions: '再生成', captioned: n => (n ? `字幕を ${n} 行生成しました。` : '字幕を生成できません。台詞と声が合いません。'), addCaption: '字幕を追加', newCaption: '新しい字幕', noCaptions: 'すべて削除', captionText: '内容', captionUnder: '訳', captionUnderHow: '下に小さく',
  captionsAs: '形式', captionsAre: { plain: '通常の字幕', lettering: '文字アニメ' }, direction: '方向性', directions: { free: '指定なし', lyricpv: '文字 PV', kinetic: 'キネティック', wa: '和風', horror: 'ホラー', pop: 'ポップ', ballad: 'バラード' }, design: 'デザイン', takeOf: n => `第 ${n} 案`, takeBefore: '前の案', takeNext: '次の案',
  letteringPlace: '文字の位置', letteringPlaces: { sides: '左右', behind: '後ろ', front: '手前' }, letteringMuch: '強さ', letteringStyle: 'スタイル', asDesigned: '案のまま', letteringColours: '配色', asStyled: '元に戻す', inks: { ground: '背景', text: '文字', accent: '強調' },
  lineTake: 'この行の案', strong: '扱い', strongs: { usual: '通常', strong: '見せ場' }, lineLayout: 'レイアウト',
  text: '文字', addText: '文字を追加', newText: '文字', textHow: '画面のどこにでも置け、時間とともに変えられます。', captionLook: 'スタイル', captionLooks: { all: '共通', own: '個別' }, weight: '太さ', weights: { usual: '太', thin: '細', regular: '並', heavy: '極太' }, spacing: '字間', back: '下地', align: '揃え', aligns: { left: '左', middle: '中央', right: '右' }, alignsDown: { left: '上', middle: '中央', right: '下' }, runs: '組み', runsAs: { across: '横書き', down: '縦書き' }, arrange: '配置', arranges: { block: 'まとめ', rows: '行ごと', steps: '階段', big: '大小', sides: '左右' }, comes: '現れ方', comings: { whole: '一度に', sung: '歌に合わせる' }, over: '前後', overs: { front: '手前', behind: '後ろ' }, below: '訳の位置', belows: { under: '各行の下', apart: '固定' },
  fonts: { sans: 'ゴシック', serif: '明朝' }, font: '書体', edge: '縁', edges: { outline: '縁取り', shadow: '影', none: 'なし' }, captionAside: '顔を避ける', captionPlace: '位置', captionPlaceHow: '画面上でドラッグ可', captionColour: '色',
  shots: 'カメラ', shotHere: '切り替え', shotHereHow: '再生位置から', shotsHow: '声の切れ目で切り替えます。大きな声では寄り、手を上げると引きます。', makeShots: 'カメラを生成', againShots: '再生成', noShots: 'すべて削除', shotsMade: n => (n ? `${n} カットを生成しました。` : 'カットを生成できません。この画面ではこれ以上寄れません。'),
  framings: { whole: '全身', waist: '半身', bust: '胸上', close: 'アップ' }, shotMove: 'カメラの動き', shotMoves: { still: '固定', in: '寄り', out: '引き', left: '左へ', right: '右へ', up: '上へ', down: '下へ', 'around-left': '左へ回る', 'around-right': '右へ回る' },
  lean: '傾き', leanBy: '回転', depth: '奥行き', byHand: '手持ち', onBeat: '拍',
  aim: '構図', aimHow: '画面上でドラッグ・ホイール可', nearHow: '画面上でホイール可', near: 'ズーム', soft: '拡大率が高く、画像がぼやける場合があります。', shotComes: '切り替え方', shotWays: { cut: 'カット', pass: '移動' }, shotTakes: '時間',
  panel: '右パネル', tabs: { ready: 'プリセット', source: '素材', moves: '動き', shots: 'カメラ', captions: '字幕', picture: '画面' }, nextVoice: '声を追加すると、口形と動きを自動生成します', height: 'タイムラインの高さ',
  addHere: '動きを追加', addHow: 'クリックまたはドラッグ',
  playHere: 'ここから再生', lock: 'ロック', unlock: 'ロックを解除', toBegin: '再生位置を区間の先頭へ', wholeLine: '全体を表示',
  play: '再生', pause: '一時停止', toStart: '先頭へ', zoomIn: '拡大', zoomOut: '縮小',
  getting: '準備中…', computing: '画面を計算中…',
  picked: n => `${n} 個の区間を選択中`, pickedHow: '1 つをドラッグするとまとめて移動します', pickAll: 'すべて選択', pickSome: '範囲選択', pickMore: '選択に追加・解除', pan: '表示位置の移動', panAlong: '左右に移動', dragEmpty: '空白をドラッグ', dragRight: '右ボタンでドラッグ', click: 'クリック',
  copySome: 'コピー', cutOut: 'カット', paste: 'ペースト', duplicate: '複製', pickAfter: 'これ以降の区間を選択', pickTime: '時間範囲を選択', dragRuler: 'ルーラーをドラッグ', timeSpan: '時間範囲', insertTime: '空白を挿入', insertTimeTip: '開始位置に同じ長さの空白を挿入し、以降を後ろへずらします', removeTime: '範囲を削除', removeTimeTip: 'この範囲の内容をすべて削除し、以降を前へ詰めます', playSpan: '範囲を再生', pasteNone: 'ペースト位置が作品の終わりを超えています。', pasteLeft: n => `${n} 個の区間はペーストできないため、省きました。`,
  segment: '区間', remove: '削除', split: '再生位置で分割', locked: 'ロック中：再生成しても保持。クリックで解除', free: 'ロック：再生成しても保持', cut: '分割',
  what: '動き', amount: '大きさ', from: '開始', long: '長さ', to: '秒', side: '左右', sides: { L: '左', R: '右', both: '両手' }, withSide: (name, side) => (side === 'both' ? name : `${name}・${side === 'L' ? '左' : '右'}`),
  enter: '登場', leave: '退場', passages: { cut: 'カット', fade: 'フェード', fadeOut: 'フェード', left: '左', right: '右', below: '下', above: '上', pop: 'ポップ' }, playPassage: '再生', playNamed: (what: string) => `${what}を再生`,
  moveGroups: { common: '共通' }, wayName: '向き', notHers: 'このキャラクターにはこの動きがありません',
  motionOf: '動かす項目', controlNot: 'このキャラクターには対応する部分がありません', controlGroups: { head: '頭', body: '体', arms: '腕', gaze: '目', face: '表情', mouth: '口', hair: '髪' }, controls: { turn: '左右の向き', up: '上下の向き', tilt: '傾げ', lean: '左右の傾き', bend: '前後の傾き', rise: '上下', lookX: '左右の視線', lookY: '上下の視線', lidLeft: '左目の開き', lidRight: '右目の開き', wide: '見開き', smile: '目の笑み', lips: '口角', brows: '眉', browLeft: '左眉', browRight: '右眉', blush: '照れ', torso: '体の向き', follow: '頭への追従', armsOut: '両腕を開く', armsAside: '両腕の左右', armLeft: '左腕を上げる', armRight: '右腕を上げる', iris: '瞳の大きさ', shutLeft: '左の閉じ目の大きさ', shutRight: '右の閉じ目の大きさ', shutUp: '閉じ目の高さ', shutTilt: '閉じ目の角度', browsTilt: '両眉の角度', browLeftTilt: '左眉の角度', browRightTilt: '右眉の角度', open: '口の開き', mouthSize: '口の大きさ', mouthUp: '口の高さ', mouthTilt: '口の角度', bangsLeft: '前髪 左', bangsMiddle: '前髪 中', bangsRight: '前髪 右', frontSway: '前髪の揺れ', frontSoft: '前髪の柔らかさ', backSway: '後ろ髪の揺れ', backSoft: '後ろ髪の柔らかさ' },
  fadeIn: '入り', fadeOut: '抜け', ease: '緩急', eases: { soft: '柔らか', crisp: '機敏', even: '一定' }, curve: '緩急の曲線', curvePoint: (n: number) => `制御点 ${n}`, course: '時間', times: '回数', waving: '速さ', then: '終了後', thens: { back: '戻る', hold: '保持' }, joining: '同じ部位の動き', joinings: { over: '入れ替え', together: '重ねる' }, cutTo: '瞬時に切替', cutTos: { none: 'なし', in: '始め', out: '終わり', both: '両端' }, gain: '音量', open: '開き', shape: '口形',
  size: 'サイズ', sizes: { '1920x1080': '横', '1080x1920': '縦', '1080x1080': '正方形' }, fps: 'フレームレート', filmFps: (fps: number) => `作品は ${fps} fps`, colour: '背景色', fades: '冒頭と末尾', fadeColour: 'フェードの色', stands: 'フィギュアの位置', standsUsual: '既定に戻す', across: '左右', high: '上下', large: '大きさ', angle: '回転', flip: '左右反転', lies: '範囲', liesAs: { fill: '画面全体', free: '自由配置' }, placing: '配置', length: '長さ', mouthSize: '口の開き', mouthShift: '口形のずれ', mouthShiftHow: '全体を前後にずらす（ミリ秒）',
  fileName: 'ファイル名', filing: { open: (n: number) => `開いています ${n}%`, save: (n: number) => `保存しています ${n}%` }, openStopped: '開く操作を中止しました。', saveStopped: '保存を中止しました。ファイルは作成していません。', openFilm: '開く…', saveFilm: 'プロジェクトとして保存…', dropFilm: 'ドロップして作品を開く', filmFile: 'フィギュア・音声・画像・動画を含み、ほかのパソコンで編集を続けられます。', exportWhats: { film: '動画', sound: '音声', picture: '現在の画面', sheet: 'コマ一覧', cuts: '切替の前後', file: 'プロジェクト' }, until: '終了', everyFrames: '間隔（フレーム）', sheetsAre: (cells, sheets) => `${cells} コマ · ${sheets} 枚`, cutsAre: (cuts, beside) => `切替 ${cuts} か所、前後 ${beside} フレームずつ`, noCuts: '切り替わりがありません。', folderName: 'フォルダ名', clarity: '解像度', quality: '画質', qualities: { small: '軽量', standard: '標準', high: '高' }, atMost: n => `最大約 ${n} MB`, withSound: '音声を含む', exportHint: '書き出し先のフォルダを選択', exporting: n => `書き出し中 ${n}%`, stop: '中止', exported: path => `書き出しました：${path}`, exportHow: 'ウィンドウを最小化すると遅くなります。',
  undone: what => `取り消しました：${what}`, undoneOf: (who, what) => `${who} の「${what}」を取り消しました`,
  plan: '構成案', planNow: '現在', planSeen: '表示する内容', planTake: 'この部分を採用', planChanged: '動画側に変更があるため、初期設定では対象外', planSay: '修正の要望', planSayOf: part => `${part} の修正の要望`, planUnsay: '要望を削除',
  planAway: '採用しない', planIn: '採用', planTaken: '構成案をタイムラインに反映しました',
  labels: { paste: 'ペースト', duplicate: '複製', 'cut-out': 'カット', 'insert-time': '空白の挿入', 'remove-time': '範囲の削除', 'plan-part': '構成案の変更', lean: '傾きの変更', depth: '奥行きの変更', alone: '映すキャラクターの変更', hand: '手持ちの変更', beat: '拍の変更', 'plan-away': '構成案の不採用', 'plan-in': '構成案の採用', performance: '演技の追加', join: 'キャラクターの追加', leave: 'キャラクターの削除', cast: 'キャラクターの変更', figure: 'フィギュアの変更', voice: '声の追加', backing: '伴奏の追加', effect: '効果音の追加', picture: '背景の追加', scene: 'コード映像の変更', code: 'コードの変更', draft: '初稿の生成', mouth: '口形の生成', captions: '字幕の生成', caption: '字幕の変更', shots: 'カメラの生成', shot: 'カットの変更', beats: '拍の変更', add: '動きの追加', move: '移動', change: '変更', remove: '削除', split: '分割', film: '画面の変更', words: '台詞の変更', name: '名前の変更', lock: 'ロック', undo: '取り消し', redo: 'やり直し' },
  lost: n => `${n} 個の区間を読み込めませんでした。`, missing: '一部の素材を読み込めません。',
  errors: { filing: '別の作品ファイルを処理中です。しばらくお待ちください。', 'scene-not-one': 'コード映像のファイルではありません。', 'scene-newer': 'このコード映像には新しい版の Studio が必要です。', 'scene-large': 'コード映像のファイルが大きすぎます。', 'scene-stopped': '実行できないコード映像があるため、ファイルは作成していません。修正または削除して再試行してください。', 'figure-left': 'このキャラクターは外されたため、演技は追加されませんでした。', 'livliv-not-one': 'LivLiv キャラクターのファイルではありません。', 'livliv-newer': 'このキャラクターには新しい版の Studio が必要です。', 'livliv-large': 'ファイルが大きすぎて開けません。', 'livliv-broken': 'キャラクターのファイルが壊れています。', 'livliv-used': '作品で使用中のため取り除けません。', 'livliv-action': 'このキャラクターは動画専用です。アクションには使えません。', 'catchlight-not-one': 'Catchlight キャラクターのファイルではありません。', 'catchlight-older': 'ファイルの形式が古すぎます。新しい Catchlight で保存し直してください。', 'catchlight-newer': 'このキャラクターには新しい版の Studio が必要です。', 'catchlight-large': 'ファイルが大きすぎて開けません。', 'catchlight-broken': 'ファイルが壊れているか、読み込めません。', 'catchlight-still': '動画で動かせるコントロールがありません。', 'figure-lost': 'グラフィックスが中断しました。作品を開き直してください。', 'no-face': '動画に顔がはっきり写っていません。', 'performance-long': '動画が 10 分を超えています。', 'face-reader': '読み取りを開始できません。Studio を再起動してください。', 'reading-busy': '別の動画を読み取っています。完了までお待ちください。', 'action-lost': 'まとめて書き出すアクションの 1 つが見つからないか、読み込めません。「選択…」で選び直してください。', 'sheet-full': 'フレームが多く 1 枚に収まりません。フレームレートを下げるか、短くしてください。', 'words-long': 'ファイルが大きすぎます。台詞や歌詞ではありません。', 'media-kind': '未対応のファイル形式です。', 'media-missing': 'ファイルが見つかりません。', 'media-path': 'ファイルが見つかりません。', 'media-large': 'ファイルが 1 GB を超えています。', 'not-a-sound': '音声を読み込めません。', 'not-a-picture': '画像を読み込めません。', 'not-a-video': '動画を読み込めません。H.264 の MP4 に変換してください。', 'film-not-one': '作品ファイルではありません。', 'film-large': '作品ファイルが大きすぎます。', 'film-broken': '作品ファイルが破損しています。', 'figure-not-here': 'この作品のフィギュアがこのパソコンにありません。別のフィギュアを選択するか、先に追加してください。', 'not-a-film': '作品を読み込めません。', 'film-newer': '新しい版の Studio で作成された作品です。更新してから開いてください。', 'no-sound': '動画に音声がありません。', 'no-encoder': 'このシステムでは MP4 を作成できません。', stopped: '書き出しを中止しました。ファイルは作成していません。', stuck: '30 秒以上進まないため、書き出しを停止しました。ファイルは作成していません。再試行してください。', 'no-voice': '先に声を追加してください。', 'backing-only': '伴奏のみでは口形を生成できません。声のみの音源、または時間つきの歌詞（LRC）を追加してください。', 'figure-not-ready': 'フィギュアを準備中です。表示後に書き出してください。', busy: '書き出し中です。完了までお待ちください。', 'the film was closed': '作品が切り替わったため、実行していません。', 'the figure was deleted': 'フィギュアが削除されたため、実行していません。', 'media-lost': 'タイムラインに読み込めない素材があります。追加し直すか、区間を削除して再試行してください。', 'no-lines': '先に音声を追加してください。', 'lines-busy': '音声を追加中です。完了までお待ちください。', 'table-astray': '対応しません。表に音声のファイル名がなく、行数も台詞の数と異なります。', 'too-long': '20 分を超える音声は追加できません。', 'no-sound-encoder': 'このシステムでは音声つき MP4 を作成できません。更新後に再試行してください。' },
  agents: 'AI 連携', agentsHow: 'ファイルやターミナルを操作できる AI に説明を貼り付けると、AI が自分で接続します。接続後は開いている作品とフィギュアの参照と編集が可能です。すべての操作を確認できます。', agentsAsk: 'AI への説明をコピー', agentsManual: '手動で追加', agentsNot: 'フィギュアの削除と描き直しサービスの利用には確認が必要です。作品の削除はできません。',
  agentsWhere: { terminal: 'ターミナルで実行', desktop: '設定 → 開発者 → 構成を編集。追加後に再起動', codex: '~/.codex/config.toml に追加', cursor: '~/.cursor/mcp.json に追加' },
  agentsWords: (server, program, setups) => `Charamove Studio をあなた自身に接続してください。このパソコンにある 2.5D キャラクターエディターで、MCP（stdio）を通じて AI がキャラクターとアニメーションを参照・編集できます。

サーバー名：${server}
起動コマンド：${program}
引数：--mcp

次の中から、あなたが動作しているプログラムの方法を選んでください。該当がない場合は、そのプログラムの MCP 設定方法に従って追加してください。

${setups}

条件：
1. 書き込む前に現在の MCP 設定を確認し、既存の内容を残すこと。
2. 追加するのは ${server} の 1 項目のみ。同名の項目がある場合は、その項目だけを更新すること。ほかの設定は変更しないこと。
3. 完了後、変更した場所と、再起動が必要かどうかを伝えること。
4. 接続後にツール get_project を呼び出し、接続を確認すること。Charamove Studio は開いておく必要があります。
`,
  agentsThere: who => `${who} が接続中`, agentsWorking: who => `${who} が編集中`, agentsCut: '切断済み。AI はアクセスできません', agentsCutOff: '切断', agentsLetIn: '再接続', copy: 'コピー', copied: 'コピーしました', copyFor: name => `${name} の設定をコピー`,
  dropSound: '離して声として追加', dropEffect: '離して効果音として追加', dropBacking: '離して伴奏として追加', dropFront: '離して前景として追加', dropPicture: '離して背景として追加', dropFirst: '先に作品を作成または開いてください',
  timeline: 'タイムライン', keyStep: '1 フレーム移動（選択した区間または再生位置）', keyStepFar: '10 フレーム移動',
}

const en: Words = {
  workspace: 'Workspace', figure: 'Figure', livlivAdjust: 'LivLiv Adjust', animation: 'Animation',
  action: 'Actions', filmsOnly: 'Films', actionsEmpty: 'No actions. Choose one under “Presets” on the right.', untitledAction: n => `Action ${n}`, writes: 'Export as', writings: { frames: 'Frames', sheet: 'Sprite sheet' }, writingsHow: { frames: 'One PNG per frame', sheet: 'All frames in one PNG, with positions and a Godot resource' }, along: 'Export with', alongHow: 'Size, position and frame rate follow the current action.', alone: 'Current only', gone: '(missing)', pickActions: 'Choose…', ownActions: 'Custom', comma: ', ', willShrink: width => `Does not fit in one picture; width will be reduced to about ${width}. Fewer frames allow a larger size.`, shrunk: (was, width) => `. Width ${was} did not fit in one picture; reduced to ${width}`,
  lines: 'Dialogue', linesEmpty: 'No dialogue. Choose “New” to start.', untitledLines: n => `Dialogue ${n}`, startLines: 'Create dialogue in bulk', startLinesHow: 'Choose a figure and add voices; moves and mouth shapes are generated.', nextLines: 'Add voices, one file per line',
  lineVoices: 'Voices', linesHow: 'One file per line; exports keep the file names. A .txt of the same name in the same folder is used as its text.', linesCount: (n, long) => `${n} ${n === 1 ? 'line' : 'lines'}, ${long}`, putFolder: 'Choose folder…', putFiles: 'Choose files…', noText: 'No text',
  lineTexts: 'Text', pasteTable: 'Paste table…', table: 'Line table', tableHow: 'Copy from a spreadsheet: one column of file names, one of text; others are ignored. Without file names, rows follow the order of the list.', tableExample: 'greet_01\tGood morning.\ngreet_02\tLet us go together today.', takeTable: 'Apply', tableTaken: (n, astray) => `Text added to ${n} ${n === 1 ? 'line' : 'lines'}. ${astray ? `${astray} ${astray === 1 ? 'row has' : 'rows have'} no matching voice.` : ''}`,
  lineText: 'Text', lineTextHow: 'Used for the mouth', lineAgain: 'Add a file of the same name to replace this voice. The mouth is regenerated; manual moves are kept, except past the new end.', playLine: 'Play line', lineBefore: 'Previous', lineAfter: 'Next', dropLines: 'Release to add dialogue, one file per line',
  linesTaken: (added, again, same) => [added ? `${added} added` : '', again ? `${again} updated` : '', same ? `${same} unchanged` : ''].filter(Boolean).join(', ') + '. ', linesUnsaid: n => (n === 1 ? '1 line has no text; its mouth is generated from sound only and may miss closed lips.' : `${n} lines have no text; their mouths are generated from sound only and may miss closed lips.`), linesLost: (n, names) => `Cannot read ${n} ${n === 1 ? 'file' : 'files'}: ${names}`, linesOver: n => `${n} not added: the limit is 20 minutes. Create another dialogue for the rest.`, linesDrafted: 'Regenerated.', noVoices: 'No voice files.',
  goingOn: (at, of) => `${at} of ${of}…`,
  lineWritings: { cues: 'Mouth cues', sheet: 'Sheets', frames: 'Frames' }, lineWritingsHow: { cues: 'Mouth timings per line and 8 mouth pictures for the game to switch. No moves.', sheet: 'One sheet with positions per line, plus mouth timings and a Godot resource.', frames: 'One PNG folder per line, plus mouth timings.' },
  ready: 'Presets', readyHow: 'Saved once changed',
  groups: { idle: 'Idle (loop)', talk: 'Talking (loop)', mouth: 'Mouth', face: 'Face', look: 'Look' }, calm: 'Calm', talking: 'Talking', still: 'Rest',
  readyName: { idle: kind => (kind ? `Idle, ${kind.toLowerCase()}` : 'Idle'), talk: kind => (kind ? `Talking, ${kind.toLowerCase()}` : 'Talking'), mouth: kind => `Mouth ${kind}`, face: kind => kind!, look: kind => `Look: ${kind!.toLowerCase()}` },
  goes: 'At the end', goings: { loop: 'Loop', once: 'Hold' }, breaths: 'Whole breathing cycles, for a seamless loop', width: 'Width', clip: 'Clip name', clipHow: 'a-z, 0-9 and -', clipWrong: 'Use only a-z, 0-9 and -.', frames: n => `${n} frames`,
  films: 'Projects', newFilm: 'New', filmName: 'Film name', untitled: n => `Film ${n}`, filmsEmpty: 'No films.',
  start: 'Create a singing or talking film', startHow: 'Choose a figure and add a voice; a first draft is generated.', startAction: 'Create a game action', startActionHow: 'Choose a figure; starts with idle.',
  her: 'Figure', pickHer: 'Choose figure', noFigures: 'Open a figure under Figure first.', newer: 'Newer version available', takeNewer: 'Update',
  openCharacter: 'Open character from another platform', characterFile: maker => `${maker} character`, characterHere: ending => `Open .${ending} file…`, packageThere: 'Open a figure under Figure', dropCharacter: 'Release to open the character', removeCharacter: name => `Remove ${name}`, characterCannot: parts => `Not available for this character: ${parts.map(part => en.rows[part]).join(', ')}.`,
  livlivLocal: 'Saved', livlivMine: 'Mine', livlivMarket: 'Market', livlivSamples: 'Featured',
  livlivConnectHow: 'Connect LivLiv to use your characters', livlivMarketConnectHow: 'Connect LivLiv to use your Market characters',
  livlivEmpty: 'No characters in your LivLiv account yet.', livlivMarketEmpty: 'No LivLiv Market characters available for Studio yet.',
  livlivImportOne: name => `Import “${name}”`, livlivNewer: 'Update available', livlivUpdate: 'Update', livlivUnavailable: 'Unavailable', livlivMore: 'Load more',
  livlivPlusExpired: 'Renew to download', livlivRemoved: 'Removed', livlivRefunded: 'Refunded',
  livlivOfflineCached: 'Could not reach LivLiv; showing the last loaded list.',
  livlivReplaceInFilm: name => `Updated “${name}”. Replace it in this film?`, livlivReplaceYes: 'Replace in film', livlivReplaceNo: 'Keep current',
  livlivMarketMissing: name => `“${name}” is from LivLiv Market`,
  livlivMarketDownload: 'Download from LivLiv', livlivMarketView: 'View on LivLiv Market',
  livlivMarketNotOwned: name => `“${name}” is not in this LivLiv account.`,
  livlivMarketRevMissing: name => `The version of “${name}” used in this project is unavailable. Use your available version instead?`,
  livlivMarketUseAvailable: 'Use available version',
  faceGroupOwn: 'Own',
  livlivAccessoriesNone: 'None',
  livlivAccessoriesTimed: 'Accessory clips on the timeline override these starting states while they play.',
  livlivFeel: 'Feel', livlivFeelOpen: 'Show', livlivFeelClose: 'Hide', livlivFeelReset: 'Reset',
  livlivFeels: { hair: 'Hair', turn: 'Turn', breath: 'Breath', nod: 'Nod', gaze: 'Gaze' },
  livlivLightLabel: 'Character lighting', whyNot: { unlit: 'Light does not affect the LivLiv characters in this film.', 'no-face': 'This character does not have this expression.', 'no-toggle': 'This character does not have this accessory.' }, livlivLightOn: 'Enable',
  toggleState: 'State', toggleStates: { on: 'Put on', off: 'Take off' },
  cast: 'Characters', shotOf: 'Of', inShot: 'Others', inShotWays: { in: 'In shot', out: 'Left out' }, addCast: 'Add character', joinedUnseen: 'Added. The current shot does not show this character; adjust it under Camera.', leaveCast: name => `Remove “${name}”`, castHow: 'Select one to edit their moves and mouth. Their bar on the timeline sets when they are on screen.', forward: 'Forward', backward: 'Backward', moveTo: name => `Move to “${name}”`, showHere: 'On screen from here', showAll: 'On screen throughout', sharedVoice: 'Shared with the others. Add one to use it alone.',
  voice: 'Voice', voiceHow: 'Speech or singing only', backing: 'Backing', backingHow: 'Music; does not affect the mouth', effect: 'Sound effects', effectHow: 'Added at the playhead, as many at once as you like',
  put: 'Add…', swap: 'Change…', takeOff: 'Remove',
  words: 'Lines or lyrics', wordsPlace: 'One sentence per line; LRC and SRT supported. Used for mouth and captions.', fromFile: 'From file…', reading: 'Reading', readingHow: 'Editable', unread: (lines: number, first: string) => `${lines === 1 ? '1 line has' : `${lines} lines have`} Chinese characters without a reading; the mouth skips them: “${first}”`, wordsLanguage: 'Language', languages: { ja: 'Japanese', zh: 'Chinese', en: 'English', ko: 'Korean' },
  scenes: 'Code scenes', sceneNew: 'New', sceneOwn: 'New scene', sceneSet: 'Settings', sceneNothing: 'Nothing to adjust', key: 'Add keyframe', keyOff: 'Remove keyframe', keyUnread: 'Only its first value is used.', sceneAim: 'Pick on the picture', sceneGoes: 'Follows', sceneGoesNone: 'Picture', sceneGoesGone: 'Not in the film', sceneNone: 'None', scenePlace: 'Position', sceneToggle: { off: 'Off', on: 'On' }, opacity: 'Opacity', dim: 'Darken', covers: 'In front of characters', coversAs: { none: 'None', all: 'All of it', drawn: 'Outlined area', picture: 'Picture…' }, coversDraw: 'Outline on the picture', coversClear: 'Clear', contact: 'Shadow on it', coversHow: 'Click to add points, or drag to trace. Click the first point or press Return to finish.', lightsHer: 'Lighting', unlit: 'Its light could not be read.', only: 'Applies to', onlyAll: 'All characters', blend: 'Blend', blends: { 'normal': 'Normal', 'overlay': 'Overlay', 'soft-light': 'Soft light', 'screen': 'Screen', 'add': 'Add', 'multiply': 'Multiply' }, mask: 'Mask', masks: { none: 'None', figures: 'Characters only', around: 'Around characters', hair: 'Hair', face: 'Face', clothes: 'Clothes', arms: 'Arms', accessories: 'Accessories', picture: 'Picture…' }, sceneCode: 'Code', sceneShow: 'Edit', sceneTake: 'Apply', sceneAgain: 'Run again',
  kept: 'Templates', keptKeep: 'Save template', keptDone: 'Saved', keptTake: 'Open…', keptOpen: 'Open scene file', keptGive: 'Export file…', keptWhere: 'Choose where to export', keptRemove: 'Remove', keptBack: 'Undo removal', keptBackOf: name => `Undo removal of ${name}`, keptTaken: name => `Template added: ${name}`, dropScene: 'Release to add the template',
  sceneGroups: { behind: 'Backdrops', over: 'Effects', words: 'Lyrics', camera: 'Camera moves', cut: 'Transitions' }, sceneNames: { flow: 'Flow', stars: 'Stars', petals: 'Petals', rain: 'Rain', grid: 'Grid', rays: 'Rays', spectrum: 'Spectrum', glints: 'Glints', sung: 'Karaoke', columns: 'Vertical', loom: 'Large', orbit: 'Orbit', handheld: 'Handheld', beat: 'Beat', drift: 'Drift', wipe: 'Bands', film: 'Film', focus: 'Blur behind', ground: 'Ground shadow', outline: 'Outline', cutout: 'Paper cutout', pencil: 'Pencil', mirrored: 'Reflection', clouded: 'In the clouds', fade: 'Crossfade', dissolve: 'Dissolve', push: 'Push', rush: 'Zoom', glitch: 'Glitch', lids: 'Blink' },
  sceneWrong: (line, message) => `${line === undefined ? '' : `Line ${line}: `}${message}`, sceneOther: 'The code was changed elsewhere. Applying overwrites that change.', sceneTroubles: { slow: 'Took too long and was stopped.', held: 'Paused: it was running when the window last failed.', room: 'Cannot start. Retry.' },
  picture: 'Backdrop', addPicture: 'Add backdrop…', addPictureFront: 'Add picture or video in front', pictureHow: 'Picture or video, from the playhead', videoLong: n => `Video, ${n.toFixed(1)} s`, videoHow: 'Loops, no sound', videoInto: 'Start at', overlap: 'Loop crossfade',
  draft: 'Generate draft', draftHow: 'Generates head, face, hands and camera from pauses in the voice, and on the beat with backing. Manual changes are kept.',
  lively: 'Movement', livelies: { 0.3: 'Low', 1: 'Medium', 1.8: 'High' }, another: 'Regenerate',
  mouth: 'Mouth', fitMouth: 'Generate mouth', fitting: 'Analysing…',
  heardOnly: 'No text; generated from sound only and may miss closed lips (m, b, p).', fitted: (n, captions) => `Generated ${n} mouth shapes${captions ? ` and ${captions} captions` : ''}.`, drafted: 'Draft generated.', space: ' ', draftedMusic: 'Generated from the music. No voice, so no mouth shapes.',
  beats: 'Beat', perMinute: n => `${n} BPM`, findBeats: 'Detect beat', noBeats: 'Beat unclear; moves do not follow it.', tickBeats: 'Beat click (not exported)', inBar: 'Beats per bar', barOf: n => `${n} per bar`,
  mends: { next: 'Bar +1 beat', half: 'Shift ½ beat', twice: 'Double', slower: 'Halve' }, mendsHow: { next: 'Moves the first beat of each bar one beat later', half: 'For beats detected between the real ones', twice: 'Counts one beat as two', slower: 'Counts two beats as one' },
  heardBeats: (n, drafted) => `Beat detected: ${n} BPM.${drafted ? ' Choose “Regenerate” to apply.' : ''}`,
  addPerformance: 'Add performance video…', performanceHow: 'Reads head, eyes, brows and mouth from a video, on this computer only', readingFace: n => `Reading ${n}%`, mouths: { voice: 'From voice', own: 'From video' },
  performed: (seconds, whole, unseen) => `Added ${seconds.toFixed(1)} s of performance${whole > seconds + 0.1 ? ` (the video is ${whole.toFixed(1)} s)` : ''}.${unseen >= 0.5 ? ` No face found for ${unseen.toFixed(1)} s of it.` : ''}`, readingStopped: 'Reading stopped.',
  rows: { camera: 'Camera', show: 'On screen', her: 'Moves', performance: 'Performance', head: 'Head', body: 'Body', face: 'Face', gaze: 'Gaze', motion: 'Curves', gesture: 'Hands', light: 'Light', wind: 'Wind', toggle: 'Accessories', mouth: 'Mouth', caption: 'Captions', front: 'Foreground', backdrop: 'Backdrop', voice: 'Voice', backing: 'Backing', effect: 'Effects' },
  kinds: {
    'turn-left': 'Turn left', 'turn-right': 'Turn right', up: 'Up', down: 'Down', 'up-left': 'Up left', 'up-right': 'Up right', 'down-left': 'Down left', 'down-right': 'Down right', 'tilt-left': 'Tilt left', 'tilt-right': 'Tilt right', nod: 'Nod', shake: 'Shake',
    curves: 'Curves', 'lean-left': 'Lean left', 'lean-right': 'Lean right', forward: 'Forward', back: 'Back', rise: 'Rise', sink: 'Sink', sway: 'Sway',
    perk: 'Perk up', 'lean-in': 'Lean in', fidget: 'Fidget', 'turn-away': 'Turn away', blinks: 'Blink twice', droop: 'Droop', 'cast-down': 'Eyes down', huff: 'Huff', glare: 'Glare', ponder: 'Ponder', tremble: 'Tremble', bow: 'Bow', giggle: 'Giggle', 'look-away': 'Look away', 'come-closer': 'Come closer', 'step-back': 'Step back', squint: 'Squint', skeptical: 'Doubt', gasp: 'Gasp', flinch: 'Flinch', hop: 'Hop',
    smile: 'Smile', beam: 'Beam', laugh: 'Laugh', angry: 'Angry', sad: 'Sad', surprised: 'Surprised', blush: 'Blush', shut: 'Eyes shut', blink: 'Blink', open: 'No blinking', 'wink-left': 'Wink left', 'wink-right': 'Wink right', 'brow-left': 'Raise left brow', 'brow-right': 'Raise right brow', left: 'Look left', right: 'Look right',
    wave: 'Wave', point: 'Point', chest: 'Hand on chest', chin: 'Chin on hand', wind: 'Wind',
    a: 'A', i: 'I', u: 'U', e: 'E', o: 'O', closed: 'Shut', narrow: 'S', picture: 'Picture', video: 'Video', code: 'Scene', voice: 'Voice', backing: 'Backing',
  },
  gazeUp: 'Look up', gazeDown: 'Look down',
  captions: 'Captions', captionsHow: 'Timed to the text and voice', captionsNone: 'Add lines or lyrics under “Source” to generate captions, or add them one by one.', makeCaptions: 'Generate captions', againCaptions: 'Regenerate', captioned: n => (n ? `Generated ${n} captions.` : 'No captions generated: text and voice do not match.'), addCaption: 'Add caption', newCaption: 'New caption', noCaptions: 'Remove all', captionText: 'Text', captionUnder: 'Translation', captionUnderHow: 'Smaller, below',
  captionsAs: 'Type', captionsAre: { plain: 'Captions', lettering: 'Kinetic type' }, direction: 'Direction', directions: { free: 'Any', lyricpv: 'Lyric video', kinetic: 'Kinetic', wa: 'Japanese', horror: 'Horror', pop: 'Pop', ballad: 'Ballad' }, design: 'Design', takeOf: n => `No. ${n}`, takeBefore: 'Previous design', takeNext: 'Next design',
  letteringPlace: 'Text position', letteringPlaces: { sides: 'Beside', behind: 'Behind', front: 'In front' }, letteringMuch: 'Intensity', letteringStyle: 'Style', asDesigned: 'As designed', letteringColours: 'Colours', asStyled: 'Reset', inks: { ground: 'Background', text: 'Text', accent: 'Accent' },
  lineTake: 'This line', strong: 'Emphasis', strongs: { usual: 'Normal', strong: 'Key line' }, lineLayout: 'Layout',
  text: 'Text', addText: 'Add text', newText: 'Text', textHow: 'Goes anywhere in the picture and can change over time.', captionLook: 'Style', captionLooks: { all: 'Shared', own: 'Own' }, weight: 'Weight', weights: { usual: 'Bold', thin: 'Thin', regular: 'Regular', heavy: 'Black' }, spacing: 'Spacing', back: 'Background', align: 'Align', aligns: { left: 'Left', middle: 'Middle', right: 'Right' }, alignsDown: { left: 'Top', middle: 'Middle', right: 'Bottom' }, runs: 'Direction', runsAs: { across: 'Horizontal', down: 'Vertical' }, arrange: 'Layout', arranges: { block: 'Block', rows: 'Rows', steps: 'Steps', big: 'Large', sides: 'Sides' }, comes: 'Appears', comings: { whole: 'At once', sung: 'As sung' }, over: 'Depth', overs: { front: 'In front', behind: 'Behind' }, below: 'Translation', belows: { under: 'Under line', apart: 'Fixed' },
  fonts: { sans: 'Sans', serif: 'Serif' }, font: 'Font', edge: 'Edge', edges: { outline: 'Outline', shadow: 'Shadow', none: 'None' }, captionAside: 'Keep off faces', captionPlace: 'Position', captionPlaceHow: 'Or drag it in the picture', captionColour: 'Colour',
  shots: 'Camera', shotHere: 'Switch to', shotHereHow: 'At the playhead', shotsHow: 'Switches at pauses: closer when loud, wider when a hand is raised.', makeShots: 'Generate shots', againShots: 'Regenerate', noShots: 'Remove all', shotsMade: n => (n ? `Generated ${n} shots.` : 'No shots generated: no closer framing is available in this picture.'),
  framings: { whole: 'Whole', waist: 'Waist up', bust: 'Chest up', close: 'Close-up' }, shotMove: 'Movement', shotMoves: { still: 'Fixed', in: 'In', out: 'Out', left: 'Left', right: 'Right', up: 'Up', down: 'Down', 'around-left': 'Orbit left', 'around-right': 'Orbit right' },
  lean: 'Tilt', leanBy: 'Turn', depth: 'Depth', byHand: 'Handheld', onBeat: 'Beat',
  aim: 'Framing', aimHow: 'Or drag or scroll the picture', nearHow: 'Or scroll the picture', near: 'Zoom', soft: 'High magnification; the picture may be soft.', shotComes: 'Transition', shotWays: { cut: 'Cut', pass: 'Move' }, shotTakes: 'Duration',
  panel: 'Right panel', tabs: { ready: 'Presets', source: 'Source', moves: 'Moves', shots: 'Camera', captions: 'Captions', picture: 'Picture' }, nextVoice: 'Add a voice to generate mouth and moves', height: 'Timeline height',
  addHere: 'Add move', addHow: 'Click, or drag to the timeline',
  playHere: 'Play from here', lock: 'Lock', unlock: 'Unlock', toBegin: 'Playhead to its start', wholeLine: 'Fit to view',
  play: 'Play', pause: 'Pause', toStart: 'To the start', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  getting: 'Preparing…', computing: 'Rendering…',
  picked: n => `${n} segments selected`, pickedHow: 'Drag one to move them all', pickAll: 'Select all', pickSome: 'Select an area', pickMore: 'Add to or remove from selection', pan: 'Pan', panAlong: 'Pan sideways', dragEmpty: 'Drag on empty space', dragRight: 'Right-button drag', click: 'Click',
  copySome: 'Copy', cutOut: 'Cut', paste: 'Paste', duplicate: 'Duplicate', pickAfter: 'Select all after here', pickTime: 'Select a time range', dragRuler: 'Drag on ruler', timeSpan: 'Time range', insertTime: 'Insert blank', insertTimeTip: 'Inserts blank time of this length at its start and moves later content back', removeTime: 'Delete range', removeTimeTip: 'Deletes everything in this range and closes the gap', playSpan: 'Play range', pasteNone: 'That is past the end of the film.', pasteLeft: n => `${n} segments could not be pasted and were left out.`,
  segment: 'Segment', remove: 'Delete', split: 'Split at playhead', locked: 'Locked: kept when regenerating. Click to unlock', free: 'Lock: keep when regenerating', cut: 'Split',
  what: 'Move', amount: 'Amount', from: 'Start', long: 'Length', to: 's', side: 'Hand', sides: { L: 'Left', R: 'Right', both: 'Both' }, withSide: (name, side) => (side === 'both' ? name : `${name}, ${side === 'L' ? 'left' : 'right'}`),
  enter: 'Entrance', leave: 'Exit', passages: { cut: 'Cut', fade: 'Fade', fadeOut: 'Fade', left: 'Left', right: 'Right', below: 'Below', above: 'Above', pop: 'Pop' }, playPassage: 'Play', playNamed: (what: string) => `Play ${what.toLowerCase()}`,
  moveGroups: { common: 'Common' }, wayName: 'Direction', notHers: 'This figure does not have this move',
  motionOf: 'Controls', controlNot: 'This figure has nothing for it to move', controlGroups: { head: 'Head', body: 'Body', arms: 'Arms', gaze: 'Eyes', face: 'Face', mouth: 'Mouth', hair: 'Hair' }, controls: { turn: 'Turn', up: 'Up, down', tilt: 'Tilt', lean: 'Lean', bend: 'Bend', rise: 'Rise', lookX: 'Look aside', lookY: 'Look up', lidLeft: 'Left eye', lidRight: 'Right eye', wide: 'Wide eyes', smile: 'Eye smile', lips: 'Lips', brows: 'Brows', browLeft: 'Left brow', browRight: 'Right brow', blush: 'Blush', torso: 'Turn body', follow: 'Follow head', armsOut: 'Arms out', armsAside: 'Arms aside', armLeft: 'Left arm up', armRight: 'Right arm up', iris: 'Pupil size', shutLeft: 'Left shut size', shutRight: 'Right shut size', shutUp: 'Shut eyes height', shutTilt: 'Shut eyes angle', browsTilt: 'Brows angle', browLeftTilt: 'Left brow angle', browRightTilt: 'Right brow angle', open: 'Open mouth', mouthSize: 'Mouth size', mouthUp: 'Mouth height', mouthTilt: 'Mouth angle', bangsLeft: 'Left bangs', bangsMiddle: 'Middle bangs', bangsRight: 'Right bangs', frontSway: 'Front hair sway', frontSoft: 'Front hair softness', backSway: 'Back hair sway', backSoft: 'Back hair softness' },
  fadeIn: 'In', fadeOut: 'Out', ease: 'Easing', eases: { soft: 'Soft', crisp: 'Crisp', even: 'Even' }, curve: 'Easing curve', curvePoint: (n: number) => `Control point ${n}`, course: 'Time', times: 'Count', waving: 'Speed', then: 'At the end', thens: { back: 'Return', hold: 'Hold' }, joining: 'With moves of the same part', joinings: { over: 'Replace', together: 'Combine' }, cutTo: 'Hard cut', cutTos: { none: 'None', in: 'Start', out: 'End', both: 'Both' }, gain: 'Volume', open: 'Open', shape: 'Shape',
  size: 'Size', sizes: { '1920x1080': 'Wide', '1080x1920': 'Tall', '1080x1080': 'Square' }, fps: 'Frame rate', filmFps: (fps: number) => `Film is ${fps} fps`, colour: 'Background', fades: 'Opening and ending', fadeColour: 'Fade colour', stands: 'Figure position', standsUsual: 'Use default', across: 'X', high: 'Y', large: 'Size', angle: 'Rotation', flip: 'Mirror', lies: 'Area', liesAs: { fill: 'Fill frame', free: 'Free' }, placing: 'Placement', length: 'Length', mouthSize: 'Mouth size', mouthShift: 'Mouth offset', mouthShiftHow: 'Shift all earlier or later (ms)',
  fileName: 'File name', filing: { open: (n: number) => `Opening ${n}%`, save: (n: number) => `Saving ${n}%` }, openStopped: 'Opening stopped.', saveStopped: 'Saving stopped. No file was created.', openFilm: 'Open…', saveFilm: 'Save project file…', dropFilm: 'Drop to open the film', filmFile: 'With its figures, sounds, pictures and videos, to go on editing on another computer.', exportWhats: { film: 'Video', sound: 'Sound', picture: 'This frame', sheet: 'Contact sheet', cuts: 'Cuts', file: 'Project file' }, until: 'End', everyFrames: 'Every (frames)', sheetsAre: (cells, sheets) => `${cells} frames · ${sheets} ${sheets === 1 ? 'sheet' : 'sheets'}`, cutsAre: (cuts, beside) => `${cuts} ${cuts === 1 ? 'cut' : 'cuts'}, ${beside} frames on each side`, noCuts: 'Nothing is cut in this film.', folderName: 'Folder name', clarity: 'Resolution', quality: 'Quality', qualities: { small: 'Small file', standard: 'Standard', high: 'High' }, atMost: n => `Up to about ${n} MB`, withSound: 'With sound', exportHint: 'Choose export folder', exporting: n => `Exporting ${n}%`, stop: 'Stop', exported: path => `Exported: ${path}`, exportHow: 'Minimising the window slows the export.',
  undone: what => `Undone: ${what}`, undoneOf: (who, what) => `Undid ${who}’s change: ${what}`,
  plan: 'Plan', planNow: 'Current', planSeen: 'What is shown', planTake: 'Include this part', planChanged: 'Changed in the film; left out by default', planSay: 'What to change', planSayOf: part => `What to change in ${part}`, planUnsay: 'Delete request',
  planAway: 'Discard', planIn: 'Apply', planTaken: 'Plan applied to the timeline',
  labels: { paste: 'paste', duplicate: 'duplicate', 'cut-out': 'cut', 'insert-time': 'insert blank', 'remove-time': 'delete range', 'plan-part': 'change plan', lean: 'change tilt', depth: 'change depth', alone: 'change who is in shot', hand: 'change handheld', beat: 'change beat follow', 'plan-away': 'discard plan', 'plan-in': 'apply plan', performance: 'add performance', join: 'add character', leave: 'remove character', cast: 'change character', beats: 'change beat', figure: 'change figure', voice: 'add voice', backing: 'add backing', effect: 'add sound effect', picture: 'add backdrop', scene: 'set code scene', code: 'change code', draft: 'generate draft', mouth: 'generate mouth', captions: 'generate captions', caption: 'change caption', shots: 'generate shots', shot: 'change shot', add: 'add move', move: 'move', change: 'change', remove: 'delete', split: 'split', film: 'change picture', words: 'change lines', name: 'rename', lock: 'lock', undo: 'undo', redo: 'redo' },
  lost: n => `${n} segments could not be read and were not loaded.`, missing: 'Some media cannot be read.',
  errors: { filing: 'Another film file is being opened or saved. Please wait.', 'scene-not-one': 'Not a scene file.', 'scene-newer': 'This scene needs a newer Studio.', 'scene-large': 'The scene file is too large.', 'scene-stopped': 'A code scene cannot run. No file was created. Fix or delete it, then retry.', 'figure-left': 'This character was removed. No performance was added.', 'livliv-not-one': 'Not a LivLiv character.', 'livliv-newer': 'This character needs a newer Studio.', 'livliv-large': 'The file is too large to open.', 'livliv-broken': 'The character’s file is damaged.', 'livliv-used': 'A film uses this character; it cannot be removed.', 'livliv-action': 'This character is for films, not for actions.', 'catchlight-not-one': 'Not a Catchlight character.', 'catchlight-older': 'The file’s format is too old. Save it again in a newer Catchlight.', 'catchlight-newer': 'This character needs a newer Studio.', 'catchlight-large': 'The file is too large to open.', 'catchlight-broken': 'The character’s file is damaged or cannot be read.', 'catchlight-still': 'This character has no controls that a film can move.', 'figure-lost': 'The graphics were interrupted. Open the film again.', 'no-face': 'No clear face in this video.', 'performance-long': 'Video is longer than 10 minutes.', 'face-reader': 'Cannot start reading. Restart Studio and retry.', 'reading-busy': 'Another video is being read. Wait until it is done.', 'action-lost': 'An action in the export is missing or unreadable. Choose them again under “Choose…”.', 'sheet-full': 'Too many frames for one picture. Lower the frame rate or shorten it.', 'words-long': 'File too large for lines or lyrics.', 'media-kind': 'Unsupported file type.', 'media-missing': 'File not found.', 'media-path': 'File not found.', 'media-large': 'File exceeds 1 GB.', 'not-a-sound': 'Cannot read this sound.', 'not-a-picture': 'Cannot read this picture.', 'not-a-video': 'Cannot read this video. Convert it to H.264 MP4.', 'film-not-one': 'Not a film file.', 'film-large': 'The film file is too large.', 'film-broken': 'The film file is damaged.', 'figure-not-here': 'The figure of this film is not on this computer. Choose another, or add it first.', 'not-a-film': 'Cannot read this film.', 'film-newer': 'Made with a newer Studio. Update to open it.', 'no-sound': 'There is no sound in the video.', 'no-encoder': 'This system cannot encode MP4.', stopped: 'Export stopped. No file was created.', stuck: 'No progress for 30 seconds; export stopped. No file was created. Retry.', 'no-voice': 'Add a voice first.', 'backing-only': 'Backing alone cannot generate a mouth. Add a separate voice or timed lyrics (LRC).', 'figure-not-ready': 'The figure is not ready. Export once it is shown.', busy: 'Exporting. Wait until it is done.', 'the film was closed': 'Another film was opened; not done.', 'the figure was deleted': 'The figure was deleted; not done.', 'media-lost': 'Unreadable media on the timeline. Add it again or delete the segment, then retry.', 'no-lines': 'Add voices first.', 'lines-busy': 'Adding voices. Wait until it is done.', 'table-astray': 'No match: the table has none of these file names, and the number of rows differs.', 'too-long': 'Sounds over 20 minutes cannot be added.', 'no-sound-encoder': 'This system cannot encode MP4 with sound. Update it and retry.' },
  agents: 'AI access', agentsHow: 'Paste the instructions to an AI that can use files or a terminal; it connects itself. It can then see and edit the open film and figure. Every step is visible.', agentsAsk: 'Copy instructions for AI', agentsManual: 'Add manually', agentsNot: 'Deleting a figure and using the redraw service need your confirmation. It cannot delete films.',
  agentsWhere: { terminal: 'Run in a terminal', desktop: 'Settings → Developer → Edit config; add, then restart', codex: 'Add to ~/.codex/config.toml', cursor: 'Add to ~/.cursor/mcp.json' },
  agentsWords: (server, program, setups) => `Please connect Charamove Studio to yourself. It is a 2.5D character editor on this computer that lets an AI see and edit characters and animations through MCP (stdio).

Server name: ${server}
Command: ${program}
Argument: --mcp

Choose the entry for the program you run in. If it is not listed, add the server the way that program configures MCP:

${setups}

Requirements:
1. Before writing, read the existing MCP configuration and keep what is there.
2. Add only the ${server} entry; if there is one of that name, update only that one. Change no other settings.
3. When done, tell me what you changed and whether a restart is needed.
4. Once connected, call the tool get_project to confirm the connection. Charamove Studio must be open.
`,
  agentsThere: who => `${who} connected`, agentsWorking: who => `${who} is editing`, agentsCut: 'Disconnected; AI has no access', agentsCutOff: 'Disconnect', agentsLetIn: 'Reconnect', copy: 'Copy', copied: 'Copied', copyFor: name => `Copy for ${name}`,
  dropSound: 'Release to add as voice', dropEffect: 'Release to add as sound effect', dropBacking: 'Release to add as backing track', dropFront: 'Release to add as foreground', dropPicture: 'Release to add as backdrop', dropFirst: 'Create or open a film first',
  timeline: 'Timeline', keyStep: 'Move one frame (selected segment or playhead)', keyStepFar: 'Move ten frames',
}

const ko: Words = {
  workspace: '작업 공간', figure: '피규어', livlivAdjust: 'LivLiv 조정', animation: '애니메이션',
  action: '액션', filmsOnly: '영상', actionsEmpty: '액션이 없습니다. 오른쪽 ‘프리셋’에서 선택하세요.', untitledAction: n => `액션 ${n}`, writes: '내보내기 형식', writings: { frames: '프레임', sheet: '스프라이트 시트' }, writingsHow: { frames: '프레임마다 PNG 한 장', sheet: '모든 프레임을 PNG 한 장에 담고 위치 표와 Godot 리소스를 함께 내보냅니다' }, along: '함께 내보내기', alongHow: '크기, 위치, 프레임 레이트는 현재 액션과 같습니다.', alone: '현재 액션만', gone: '(없음)', pickActions: '액션 선택…', ownActions: '사용자 지정', comma: ', ', willShrink: width => `한 장에 들어가지 않아 너비를 약 ${width}px로 줄입니다. 프레임 수를 줄이면 더 크게 내보낼 수 있습니다.`, shrunk: (was, width) => `. 너비 ${was}px가 한 장에 들어가지 않아 ${width}px로 줄였습니다`,
  lines: '대사', linesEmpty: '대사가 없습니다. ‘만들기’로 시작하세요.', untitledLines: n => `대사 ${n}`, startLines: '대사 일괄 제작', startLinesHow: '피규어를 선택하고 음성을 추가하면 동작과 입 모양이 자동으로 생성됩니다.', nextLines: '음성 추가, 파일 하나가 한 문장',
  lineVoices: '음성', linesHow: '파일 하나가 한 문장이며, 내보낼 때 파일 이름을 그대로 사용합니다. 같은 폴더에 같은 이름의 .txt가 있으면 대사로 사용합니다.', linesCount: (n, long) => `${n}문장, ${long}`, putFolder: '폴더 선택…', putFiles: '파일 선택…', noText: '대사 없음',
  lineTexts: '대사', pasteTable: '대사 표 붙여넣기…', table: '대사 표', tableHow: '스프레드시트에서 복사하세요. 한 열은 파일 이름, 한 열은 대사이며 다른 열은 무시합니다. 파일 이름이 없으면 목록 순서대로 적용합니다.', tableExample: 'greet_01\t좋은 아침이에요.\ngreet_02\t오늘도 같이 가요.', takeTable: '적용', tableTaken: (n, astray) => `${n}문장에 대사를 추가했습니다. ${astray ? `${astray}행은 맞는 음성이 없습니다.` : ''}`,
  lineText: '대사', lineTextHow: '입 모양 생성에 사용합니다', lineAgain: '같은 이름의 파일을 추가하면 이 음성이 교체됩니다. 입 모양은 다시 생성되고, 직접 추가한 동작은 새 길이를 넘는 것을 제외하고 유지됩니다.', playLine: '이 문장 재생', lineBefore: '이전 문장', lineAfter: '다음 문장', dropLines: '놓으면 대사로 추가합니다. 파일 하나가 한 문장입니다',
  linesTaken: (added, again, same) => [added ? `${added}개 추가` : '', again ? `${again}개 업데이트` : '', same ? `${same}개 변경 없음` : ''].filter(Boolean).join(', ') + '. ', linesUnsaid: n => `${n}문장에 대사가 없어 소리만으로 생성합니다. 입을 다무는 소리가 빠질 수 있습니다.`, linesLost: (n, names) => `파일 ${n}개를 읽을 수 없습니다: ${names}`, linesOver: n => `한도가 20분이라 ${n}개를 추가하지 못했습니다. 나머지는 새 대사를 만들어 추가하세요.`, linesDrafted: '다시 생성했습니다.', noVoices: '음성 파일이 없습니다.',
  goingOn: (at, of) => `${of}개 중 ${at}번째…`,
  lineWritings: { cues: '입 모양 타이밍', sheet: '시트', frames: '프레임' }, lineWritingsHow: { cues: '문장별 입 모양 타이밍과 게임에서 전환할 입 이미지 8장입니다. 동작은 포함되지 않습니다.', sheet: '문장마다 시트 한 장과 위치 표, 입 모양 타이밍, Godot 리소스를 내보냅니다.', frames: '문장마다 PNG 폴더 하나와 입 모양 타이밍을 내보냅니다.' },
  ready: '프리셋', readyHow: '변경하면 저장됩니다',
  groups: { idle: '대기(반복)', talk: '말하기(반복)', mouth: '입', face: '표정', look: '시선' }, calm: '차분하게', talking: '말하는 중', still: '정지',
  readyName: { idle: kind => (kind ? `대기, ${kind}` : '대기'), talk: kind => (kind ? `말하기, ${kind}` : '말하기'), mouth: kind => `입 ${kind}`, face: kind => kind!, look: kind => `시선: ${kind}` },
  goes: '끝나면', goings: { loop: '반복', once: '멈춤' }, breaths: '호흡 주기에 맞춰 끊김 없이 반복', width: '너비', clip: '클립 이름', clipHow: 'a-z, 0-9, -', clipWrong: 'a-z, 0-9, -만 사용할 수 있습니다.', frames: n => `${n}프레임`,
  films: '프로젝트', newFilm: '만들기', filmName: '영상 이름', untitled: n => `영상 ${n}`, filmsEmpty: '영상이 없습니다.',
  start: '노래하거나 말하는 영상 만들기', startHow: '피규어를 선택하고 음성을 추가하면 초안이 생성됩니다.', startAction: '게임 액션 만들기', startActionHow: '피규어를 선택하세요. 대기 동작부터 시작합니다.',
  her: '피규어', pickHer: '피규어 선택', noFigures: '먼저 ‘피규어’에서 피규어를 여세요.', newer: '피규어의 새 버전이 있습니다', takeNewer: '업데이트',
  openCharacter: '다른 플랫폼 캐릭터 열기', characterFile: maker => `${maker} 캐릭터`, characterHere: ending => `.${ending} 파일 열기…`, packageThere: '‘피규어’에서 피규어 열기', dropCharacter: '놓으면 캐릭터를 엽니다', removeCharacter: name => `‘${name}’ 제거`, characterCannot: parts => `이 캐릭터에서 사용할 수 없는 항목: ${parts.map(part => ko.rows[part]).join(', ')}.`,
  livlivLocal: '저장됨', livlivMine: '내 캐릭터', livlivMarket: 'Market', livlivSamples: '추천',
  livlivConnectHow: 'LivLiv를 연결해 내 캐릭터 사용', livlivMarketConnectHow: 'LivLiv를 연결해 Market 캐릭터 사용',
  livlivEmpty: 'LivLiv 계정에 아직 캐릭터가 없습니다.', livlivMarketEmpty: 'Studio에서 사용할 수 있는 Market 캐릭터가 없습니다.',
  livlivImportOne: name => `“${name}” 가져오기`, livlivNewer: '새 버전', livlivUpdate: '업데이트', livlivUnavailable: '다운로드 불가', livlivMore: '더 보기',
  livlivPlusExpired: '갱신 후 다운로드', livlivRemoved: '판매 중단', livlivRefunded: '환불됨',
  livlivOfflineCached: 'LivLiv에 연결할 수 없어 지난 목록을 표시하고 있습니다.',
  livlivReplaceInFilm: name => `‘${name}’을(를) 업데이트했습니다. 이 영상에서도 새 버전으로 바꿀까요?`, livlivReplaceYes: '새 버전으로 바꾸기', livlivReplaceNo: '현재 유지',
  livlivMarketMissing: name => `‘${name}’은(는) LivLiv Market 캐릭터입니다`,
  livlivMarketDownload: 'LivLiv에서 다운로드', livlivMarketView: 'LivLiv Market에서 보기',
  livlivMarketNotOwned: name => `현재 LivLiv 계정에 ‘${name}’이(가) 없습니다.`,
  livlivMarketRevMissing: name => `프로젝트에서 사용한 ‘${name}’ 버전을 받을 수 없습니다. 보유한 버전으로 대신할까요?`,
  livlivMarketUseAvailable: '보유한 버전 사용',
  faceGroupOwn: '고유',
  livlivAccessoriesNone: '없음',
  livlivAccessoriesTimed: '타임라인의 소품 구간은 재생되는 동안 여기의 초기 설정을 덮어씁니다.',
  livlivFeel: '움직임 느낌', livlivFeelOpen: '펼치기', livlivFeelClose: '접기', livlivFeelReset: '기본값 복원',
  livlivFeels: { hair: '머리카락', turn: '고개 돌림', breath: '호흡', nod: '끄덕임', gaze: '시선' },
  livlivLightLabel: '캐릭터 조명', whyNot: { unlit: '이 영상에서는 조명이 LivLiv 캐릭터에 적용되지 않습니다.', 'no-face': '이 캐릭터에는 해당 고유 표정이 없습니다.', 'no-toggle': '이 캐릭터에는 해당 소품이 없습니다.' }, livlivLightOn: '켜기',
  toggleState: '상태', toggleStates: { on: '착용', off: '해제' },
  cast: '캐릭터', shotOf: '대상', inShot: '다른 캐릭터', inShotWays: { in: '화면에 포함', out: '제외' }, addCast: '캐릭터 추가', joinedUnseen: '추가했습니다. 현재 샷에는 이 캐릭터가 보이지 않습니다. ‘카메라’에서 조정하세요.', leaveCast: name => `‘${name}’ 제거`, castHow: '선택하면 동작과 입 모양을 편집할 수 있습니다. 화면에 나오는 시간은 타임라인의 등장 막대로 조정합니다.', forward: '앞으로', backward: '뒤로', moveTo: name => `이동: ${name}`, showHere: '여기부터 등장', showAll: '계속 등장', sharedVoice: '다른 캐릭터와 공유 중입니다. 따로 사용하려면 추가하세요.',
  voice: '음성', voiceHow: '말소리나 노래만 있는 트랙', backing: '반주', backingHow: '음악, 입 모양에는 영향을 주지 않습니다', effect: '효과음', effectHow: '재생 헤드 위치에 추가되며 여러 개를 동시에 사용할 수 있습니다',
  put: '추가…', swap: '변경…', takeOff: '제거',
  words: '대사 또는 가사', wordsPlace: '한 줄에 한 문장. LRC와 SRT를 지원합니다. 입 모양과 자막에 사용합니다.', fromFile: '파일에서…', reading: '독음', readingHow: '직접 수정할 수 있습니다', unread: (lines: number, first: string) => `${lines}문장에 독음이 없는 한자가 있어 입 모양에서 건너뜁니다: ‘${first}’`, wordsLanguage: '언어', languages: { ja: '일본어', zh: '중국어', en: '영어', ko: '한국어' },
  scenes: '코드 장면', sceneNew: '만들기', sceneOwn: '새 장면', sceneSet: '장면 설정', sceneNothing: '조정할 항목이 없습니다', key: '키프레임 추가', keyOff: '키프레임 삭제', keyUnread: '시작할 때의 값만 사용합니다.', sceneAim: '화면에서 선택', sceneGoes: '따라가기', sceneGoesNone: '화면', sceneGoesGone: '영상에 없음', sceneNone: '없음', scenePlace: '위치', sceneToggle: { off: '끔', on: '켬' }, opacity: '불투명도', dim: '어둡게', covers: '캐릭터 가리기', coversAs: { none: '없음', all: '전체', drawn: '영역 지정', picture: '이미지…' }, coversDraw: '화면에서 영역 지정', coversClear: '지우기', contact: '드리운 그림자', coversHow: '클릭하면 점이 추가되고, 누른 채 움직이면 윤곽을 따라 그립니다. 첫 점을 클릭하거나 Return 키를 누르면 완료됩니다.', lightsHer: '조명 효과', unlit: '빛을 읽을 수 없습니다.', only: '적용 대상', onlyAll: '모든 캐릭터', blend: '혼합', blends: { 'normal': '표준', 'overlay': '오버레이', 'soft-light': '소프트 라이트', 'screen': '스크린', 'add': '더하기', 'multiply': '곱하기' }, mask: '마스크', masks: { none: '없음', figures: '캐릭터에만', around: '캐릭터 제외', hair: '머리카락', face: '얼굴', clothes: '옷', arms: '팔', accessories: '액세서리', picture: '이미지…' }, sceneCode: '코드', sceneShow: '편집', sceneTake: '적용', sceneAgain: '다시 실행',
  kept: '템플릿', keptKeep: '템플릿으로 저장', keptDone: '저장했습니다', keptTake: '열기…', keptOpen: '장면 파일 열기', keptGive: '파일로 내보내기…', keptWhere: '내보낼 위치를 선택하세요', keptRemove: '제거', keptBack: '제거 취소', keptBackOf: name => `‘${name}’ 제거 취소`, keptTaken: name => `템플릿을 추가했습니다: ${name}`, dropScene: '놓으면 템플릿으로 추가합니다',
  sceneGroups: { behind: '배경', over: '효과', words: '가사', camera: '카메라 워크', cut: '전환' }, sceneNames: { flow: '흐르는 빛', stars: '별하늘', petals: '꽃잎', rain: '밤비', grid: '그리드', rays: '방사선', spectrum: '스펙트럼', glints: '빛망울', sung: '가라오케', columns: '세로쓰기', loom: '큰 글자', orbit: '궤도', handheld: '핸드헬드', beat: '비트', drift: '일렁임', wipe: '색 띠', film: '필름', focus: '배경 흐림', ground: '바닥 그림자', outline: '윤곽선', cutout: '종이 오리기', pencil: '연필', mirrored: '반사', clouded: '구름 속', fade: '크로스페이드', dissolve: '디졸브', push: '밀어내기', rush: '줌', glitch: '글리치', lids: '눈 깜빡임' },
  sceneWrong: (line, message) => `${line === undefined ? '' : `${line}행: `}${message}`, sceneOther: '다른 곳에서 코드가 변경되었습니다. 적용하면 그 변경을 덮어씁니다.', sceneTroubles: { slow: '실행 시간이 너무 길어 중지했습니다.', held: '지난번 창이 비정상 종료될 때 실행 중이어서 일시 중지했습니다.', room: '시작할 수 없습니다. 다시 시도하세요.' },
  picture: '배경', addPicture: '배경 추가…', addPictureFront: '전경 이미지 또는 비디오 추가', pictureHow: '이미지 또는 비디오, 재생 헤드 위치부터', videoLong: n => `비디오, ${n.toFixed(1)}초`, videoHow: '반복 재생, 소리 없음', videoInto: '시작 위치', overlap: '반복 이음새',
  draft: '초안 생성', draftHow: '음성의 쉼에 맞춰 머리, 표정, 손, 카메라를 생성하고 반주가 있으면 박자를 따릅니다. 직접 변경한 구간은 유지됩니다.',
  lively: '동작량', livelies: { 0.3: '적게', 1: '보통', 1.8: '많이' }, another: '다시 생성',
  mouth: '입 모양', fitMouth: '입 모양 생성', fitting: '분석 중…',
  heardOnly: '대사가 없어 소리만으로 생성합니다. 입을 다무는 소리(m, b, p)가 빠질 수 있습니다.', fitted: (n, captions) => `입 모양 ${n}개${captions ? `와 자막 ${captions}개` : ''}를 생성했습니다.`, drafted: '초안을 생성했습니다.', space: ' ', draftedMusic: '음악에 맞춰 생성했습니다. 음성이 없어 입 모양은 포함되지 않습니다.',
  beats: '박자', perMinute: n => `${n} BPM`, findBeats: '박자 감지', noBeats: '박자가 뚜렷하지 않아 동작이 따르지 않습니다.', tickBeats: '박자 소리(내보내지 않음)', inBar: '마디당 박 수', barOf: n => `${n}박`,
  mends: { next: '마디 +1박', half: '반 박 이동', twice: '두 배로', slower: '절반으로' }, mendsHow: { next: '각 마디의 첫 박을 한 박 뒤로 옮깁니다', half: '실제 박 사이에서 감지되었을 때 사용합니다', twice: '한 박을 두 박으로 셉니다', slower: '두 박을 한 박으로 셉니다' },
  heardBeats: (n, drafted) => `박자를 감지했습니다: ${n} BPM.${drafted ? ' 적용하려면 ‘다시 생성’을 선택하세요.' : ''}`,
  addPerformance: '연기 비디오 추가…', performanceHow: '비디오에서 머리, 눈, 눈썹, 입을 읽습니다. 이 컴퓨터에서만 처리합니다', readingFace: n => `읽는 중 ${n}%`, mouths: { voice: '음성 기준', own: '비디오 기준' },
  performed: (seconds, whole, unseen) => `연기 ${seconds.toFixed(1)}초를 추가했습니다${whole > seconds + 0.1 ? `(비디오 전체 ${whole.toFixed(1)}초)` : ''}.${unseen >= 0.5 ? ` 그중 ${unseen.toFixed(1)}초는 얼굴을 찾지 못했습니다.` : ''}`, readingStopped: '읽기를 중지했습니다.',
  rows: { camera: '카메라', show: '등장', her: '동작', performance: '연기', head: '머리', body: '몸', face: '표정', gaze: '시선', motion: '곡선', gesture: '손', light: '조명', wind: '바람', toggle: '소품', mouth: '입', caption: '자막', front: '전경', backdrop: '배경', voice: '음성', backing: '반주', effect: '효과음' },
  kinds: {
    'turn-left': '고개 왼쪽으로', 'turn-right': '고개 오른쪽으로', up: '고개 들기', down: '고개 숙이기', 'up-left': '왼쪽 위', 'up-right': '오른쪽 위', 'down-left': '왼쪽 아래', 'down-right': '오른쪽 아래', 'tilt-left': '왼쪽 기울임', 'tilt-right': '오른쪽 기울임', nod: '끄덕임', shake: '고개 젓기',
    curves: '곡선', 'lean-left': '왼쪽으로 기울이기', 'lean-right': '오른쪽으로 기울이기', forward: '앞으로', back: '뒤로', rise: '몸 펴기', sink: '몸 낮추기', sway: '흔들기',
    perk: '신나서 들썩', 'lean-in': '몸 내밀기', fidget: '꼼지락', 'turn-away': '고개 돌리기', blinks: '두 번 깜빡임', droop: '축 처짐', 'cast-down': '눈 내리깔기', huff: '흥 하기', glare: '노려보기', ponder: '고민하기', tremble: '떨기', bow: '고개 숙여 인사', giggle: '킥킥 웃기', 'look-away': '시선 피하기', 'come-closer': '가까이 오기', 'step-back': '물러서기', squint: '눈 가늘게 뜨기', skeptical: '의심', gasp: '숨 들이켜기', flinch: '움찔', hop: '깡충',
    smile: '미소', beam: '환한 미소', laugh: '크게 웃음', angry: '화남', sad: '슬픔', surprised: '놀람', blush: '홍조', shut: '눈 감음', blink: '눈 깜빡임', open: '깜빡이지 않기', 'wink-left': '왼쪽 윙크', 'wink-right': '오른쪽 윙크', 'brow-left': '왼쪽 눈썹 올리기', 'brow-right': '오른쪽 눈썹 올리기', left: '왼쪽 보기', right: '오른쪽 보기',
    wave: '손 흔들기', point: '가리키기', chest: '가슴에 손', chin: '턱 괴기', wind: '바람',
    a: '아', i: '이', u: '우', e: '에', o: '오', closed: '다묾', narrow: '스', picture: '이미지', video: '비디오', code: '장면', voice: '음성', backing: '반주',
  },
  gazeUp: '위 보기', gazeDown: '아래 보기',
  captions: '자막', captionsHow: '대사와 음성에 맞춰 타이밍을 정합니다', captionsNone: '‘소스’에서 대사나 가사를 추가하면 자막을 생성할 수 있습니다. 하나씩 추가할 수도 있습니다.', makeCaptions: '자막 생성', againCaptions: '다시 생성', captioned: n => (n ? `자막 ${n}개를 생성했습니다.` : '대사와 음성이 맞지 않아 자막을 생성하지 못했습니다.'), addCaption: '자막 추가', newCaption: '새 자막', noCaptions: '모두 제거', captionText: '내용', captionUnder: '번역', captionUnderHow: '아래에 작게 표시',
  captionsAs: '종류', captionsAre: { plain: '자막', lettering: '키네틱 타이포' }, direction: '콘셉트', directions: { free: '자유', lyricpv: '리릭 비디오', kinetic: '키네틱', wa: '일본풍', horror: '호러', pop: '팝', ballad: '발라드' }, design: '디자인', takeOf: n => `${n}번`, takeBefore: '이전 디자인', takeNext: '다음 디자인',
  letteringPlace: '글자 위치', letteringPlaces: { sides: '옆', behind: '뒤', front: '앞' }, letteringMuch: '강도', letteringStyle: '스타일', asDesigned: '디자인대로', letteringColours: '색', asStyled: '초기화', inks: { ground: '배경', text: '글자', accent: '강조' },
  lineTake: '이 문장', strong: '강조', strongs: { usual: '보통', strong: '핵심 문장' }, lineLayout: '레이아웃',
  text: '텍스트', addText: '텍스트 추가', newText: '텍스트', textHow: '화면 어디에나 놓을 수 있고 시간에 따라 바꿀 수 있습니다.', captionLook: '스타일', captionLooks: { all: '공통', own: '개별' }, weight: '굵기', weights: { usual: '굵게', thin: '가늘게', regular: '보통', heavy: '아주 굵게' }, spacing: '자간', back: '배경', align: '정렬', aligns: { left: '왼쪽', middle: '가운데', right: '오른쪽' }, alignsDown: { left: '위', middle: '가운데', right: '아래' }, runs: '쓰기 방향', runsAs: { across: '가로', down: '세로' }, arrange: '배치', arranges: { block: '블록', rows: '여러 줄', steps: '계단', big: '크게', sides: '양옆' }, comes: '나타나기', comings: { whole: '한 번에', sung: '노래에 맞춰' }, over: '깊이', overs: { front: '앞', behind: '뒤' }, below: '번역', belows: { under: '문장 아래', apart: '고정 위치' },
  fonts: { sans: '고딕', serif: '명조' }, font: '글꼴', edge: '가장자리', edges: { outline: '윤곽선', shadow: '그림자', none: '없음' }, captionAside: '얼굴 피하기', captionPlace: '위치', captionPlaceHow: '화면에서 드래그해도 됩니다', captionColour: '색',
  shots: '카메라', shotHere: '전환할 샷', shotHereHow: '재생 헤드 위치에서', shotsHow: '쉬는 곳에서 전환하며, 소리가 크면 가까이, 손을 들면 넓게 잡습니다.', makeShots: '샷 생성', againShots: '다시 생성', noShots: '모두 제거', shotsMade: n => (n ? `샷 ${n}개를 생성했습니다.` : '이 화면에서는 더 가까이 잡을 수 없어 샷을 생성하지 못했습니다.'),
  framings: { whole: '전체', waist: '허리 위', bust: '가슴 위', close: '클로즈업' }, shotMove: '움직임', shotMoves: { still: '고정', in: '다가가기', out: '멀어지기', left: '왼쪽', right: '오른쪽', up: '위', down: '아래', 'around-left': '왼쪽으로 돌기', 'around-right': '오른쪽으로 돌기' },
  lean: '기울기', leanBy: '회전', depth: '원근', byHand: '핸드헬드', onBeat: '박자',
  aim: '구도', aimHow: '화면을 드래그하거나 스크롤해도 됩니다', nearHow: '화면을 스크롤해도 됩니다', near: '확대', soft: '확대율이 높아 화면이 흐릴 수 있습니다.', shotComes: '전환', shotWays: { cut: '컷', pass: '이동' }, shotTakes: '길이',
  panel: '오른쪽 패널', tabs: { ready: '프리셋', source: '소스', moves: '동작', shots: '카메라', captions: '자막', picture: '화면' }, nextVoice: '음성을 추가하면 입 모양과 동작이 생성됩니다', height: '타임라인 높이',
  addHere: '동작 추가', addHow: '클릭하거나 타임라인으로 드래그하세요',
  playHere: '여기부터 재생', lock: '잠금', unlock: '잠금 해제', toBegin: '재생 헤드를 시작 위치로', wholeLine: '전체 보기',
  play: '재생', pause: '일시 정지', toStart: '처음으로', zoomIn: '확대', zoomOut: '축소',
  getting: '준비 중…', computing: '렌더링 중…',
  picked: n => `구간 ${n}개 선택됨`, pickedHow: '하나를 드래그하면 모두 이동합니다', pickAll: '모두 선택', pickSome: '영역 선택', pickMore: '선택에 추가 또는 제외', pan: '이동', panAlong: '좌우 이동', dragEmpty: '빈 곳 드래그', dragRight: '오른쪽 버튼 드래그', click: '클릭',
  copySome: '복사', cutOut: '잘라내기', paste: '붙여넣기', duplicate: '복제', pickAfter: '이후 모두 선택', pickTime: '시간 범위 선택', dragRuler: '눈금자 드래그', timeSpan: '시간 범위', insertTime: '빈 시간 삽입', insertTimeTip: '시작 위치에 같은 길이의 빈 시간을 넣고 이후 내용을 뒤로 밉니다', removeTime: '범위 삭제', removeTimeTip: '이 범위의 내용을 모두 삭제하고 빈 곳을 붙입니다', playSpan: '범위 재생', pasteNone: '영상 끝을 넘는 위치입니다.', pasteLeft: n => `구간 ${n}개는 붙여넣지 못해 제외했습니다.`,
  segment: '구간', remove: '삭제', split: '재생 헤드에서 나누기', locked: '잠김: 다시 생성해도 유지됩니다. 클릭하면 해제합니다', free: '잠그면 다시 생성해도 유지됩니다', cut: '나누기',
  what: '동작', amount: '크기', from: '시작', long: '길이', to: '초', side: '손', sides: { L: '왼쪽', R: '오른쪽', both: '양손' }, withSide: (name, side) => (side === 'both' ? name : `${name}, ${side === 'L' ? '왼쪽' : '오른쪽'}`),
  enter: '등장', leave: '퇴장', passages: { cut: '바로', fade: '페이드', fadeOut: '페이드', left: '왼쪽', right: '오른쪽', below: '아래', above: '위', pop: '팝' }, playPassage: '재생', playNamed: (what: string) => `${what} 재생`,
  moveGroups: { common: '자주 사용' }, wayName: '방향', notHers: '이 피규어에는 없는 동작입니다',
  motionOf: '컨트롤', controlNot: '이 피규어에는 움직일 대상이 없습니다', controlGroups: { head: '머리', body: '몸', arms: '팔', gaze: '눈', face: '얼굴', mouth: '입', hair: '머리카락' }, controls: { turn: '좌우 회전', up: '상하', tilt: '기울기', lean: '좌우 기울기', bend: '앞뒤 기울기', rise: '높낮이', lookX: '시선 좌우', lookY: '시선 상하', lidLeft: '왼쪽 눈', lidRight: '오른쪽 눈', wide: '크게 뜨기', smile: '눈웃음', lips: '입꼬리', brows: '눈썹', browLeft: '왼쪽 눈썹', browRight: '오른쪽 눈썹', blush: '홍조', torso: '몸 돌리기', follow: '머리 따라가기', armsOut: '팔 벌리기', armsAside: '팔 좌우', armLeft: '왼팔 들기', armRight: '오른팔 들기', iris: '눈동자 크기', shutLeft: '감은 왼눈 크기', shutRight: '감은 오른눈 크기', shutUp: '감은 눈 높이', shutTilt: '감은 눈 각도', browsTilt: '눈썹 각도', browLeftTilt: '왼쪽 눈썹 각도', browRightTilt: '오른쪽 눈썹 각도', open: '입 벌리기', mouthSize: '입 크기', mouthUp: '입 높이', mouthTilt: '입 각도', bangsLeft: '왼쪽 앞머리', bangsMiddle: '가운데 앞머리', bangsRight: '오른쪽 앞머리', frontSway: '앞머리 흔들림', frontSoft: '앞머리 부드러움', backSway: '뒷머리 흔들림', backSoft: '뒷머리 부드러움' },
  fadeIn: '페이드 인', fadeOut: '페이드 아웃', ease: '이징', eases: { soft: '부드럽게', crisp: '빠르게', even: '일정하게' }, curve: '이징 곡선', curvePoint: (n: number) => `조절점 ${n}`, course: '시간', times: '횟수', waving: '속도', then: '끝나면', thens: { back: '되돌리기', hold: '유지' }, joining: '같은 부위의 동작과', joinings: { over: '대체', together: '합치기' }, cutTo: '전환 없이 바로', cutTos: { none: '없음', in: '시작', out: '끝', both: '양쪽' }, gain: '음량', open: '벌림', shape: '모양',
  size: '크기', sizes: { '1920x1080': '가로', '1080x1920': '세로', '1080x1080': '정사각형' }, fps: '프레임 레이트', filmFps: (fps: number) => `영상은 ${fps} fps입니다`, colour: '배경색', fades: '시작과 끝', fadeColour: '페이드 색', stands: '피규어 위치', standsUsual: '기본값 사용', across: 'X', high: 'Y', large: '크기', angle: '회전', flip: '좌우 반전', lies: '영역', liesAs: { fill: '화면 채우기', free: '자유' }, placing: '배치', length: '길이', mouthSize: '입 크기', mouthShift: '입 모양 오프셋', mouthShiftHow: '전체를 앞뒤로 이동(ms)',
  fileName: '파일 이름', filing: { open: (n: number) => `여는 중 ${n}%`, save: (n: number) => `저장 중 ${n}%` }, openStopped: '열기를 중지했습니다.', saveStopped: '저장을 중지했습니다. 파일은 만들어지지 않았습니다.', openFilm: '열기…', saveFilm: '프로젝트 파일 저장…', dropFilm: '놓으면 영상을 엽니다', filmFile: '피규어, 소리, 이미지, 비디오가 모두 포함되어 다른 컴퓨터에서 계속 편집할 수 있습니다.', exportWhats: { film: '비디오', sound: '소리', picture: '현재 프레임', sheet: '콘택트 시트', cuts: '컷 목록', file: '프로젝트 파일' }, until: '끝', everyFrames: '간격(프레임)', sheetsAre: (cells, sheets) => `${cells}프레임 · ${sheets}장`, cutsAre: (cuts, beside) => `컷 ${cuts}개, 앞뒤 ${beside}프레임씩`, noCuts: '이 영상에는 컷이 없습니다.', folderName: '폴더 이름', clarity: '해상도', quality: '품질', qualities: { small: '작은 파일', standard: '표준', high: '높음' }, atMost: n => `최대 약 ${n} MB`, withSound: '소리 포함', exportHint: '내보낼 폴더를 선택하세요', exporting: n => `내보내는 중 ${n}%`, stop: '중지', exported: path => `내보냈습니다: ${path}`, exportHow: '창을 최소화하면 내보내기가 느려집니다.',
  undone: what => `실행 취소: ${what}`, undoneOf: (who, what) => `${who}의 변경을 취소했습니다: ${what}`,
  plan: '계획', planNow: '현재', planSeen: '표시할 내용', planTake: '이 부분 포함', planChanged: '영상에서 변경되어 기본적으로 제외됩니다', planSay: '수정할 내용', planSayOf: part => `${part}: 수정할 내용`, planUnsay: '요청 삭제',
  planAway: '버리기', planIn: '적용', planTaken: '계획을 타임라인에 적용했습니다',
  labels: { paste: '붙여넣기', duplicate: '복제', 'cut-out': '잘라내기', 'insert-time': '빈 시간 삽입', 'remove-time': '범위 삭제', 'plan-part': '계획 변경', lean: '기울기 변경', depth: '원근 변경', alone: '화면에 나오는 캐릭터 변경', hand: '핸드헬드 변경', beat: '박자 따라가기 변경', 'plan-away': '계획 버리기', 'plan-in': '계획 적용', performance: '연기 추가', join: '캐릭터 추가', leave: '캐릭터 제거', cast: '캐릭터 변경', beats: '박자 변경', figure: '피규어 변경', voice: '음성 추가', backing: '반주 추가', effect: '효과음 추가', picture: '배경 추가', scene: '코드 장면 설정', code: '코드 변경', draft: '초안 생성', mouth: '입 모양 생성', captions: '자막 생성', caption: '자막 변경', shots: '샷 생성', shot: '샷 변경', add: '동작 추가', move: '이동', change: '변경', remove: '삭제', split: '나누기', film: '화면 변경', words: '대사 변경', name: '이름 변경', lock: '잠금', undo: '실행 취소', redo: '다시 실행' },
  lost: n => `구간 ${n}개를 읽을 수 없어 불러오지 않았습니다.`, missing: '읽을 수 없는 미디어가 있습니다.',
  errors: { filing: '다른 영상 파일을 열거나 저장하는 중입니다. 잠시 기다리세요.', 'scene-not-one': '장면 파일이 아닙니다.', 'scene-newer': '더 새로운 Studio가 필요한 장면입니다.', 'scene-large': '장면 파일이 너무 큽니다.', 'scene-stopped': '실행할 수 없는 코드 장면이 있어 파일을 만들지 않았습니다. 수정하거나 삭제한 뒤 다시 시도하세요.', 'figure-left': '캐릭터가 제거되어 연기를 추가하지 않았습니다.', 'livliv-not-one': 'LivLiv 캐릭터가 아닙니다.', 'livliv-newer': '더 새로운 Studio가 필요한 캐릭터입니다.', 'livliv-large': '파일이 너무 커서 열 수 없습니다.', 'livliv-broken': '캐릭터 파일이 손상되었습니다.', 'livliv-used': '영상에서 사용 중인 캐릭터라 제거할 수 없습니다.', 'livliv-action': '이 캐릭터는 영상에서만 사용할 수 있으며 액션에는 사용할 수 없습니다.', 'catchlight-not-one': 'Catchlight 캐릭터가 아닙니다.', 'catchlight-older': '파일 형식이 너무 오래되었습니다. 최신 Catchlight에서 다시 저장하세요.', 'catchlight-newer': '더 새로운 Studio가 필요한 캐릭터입니다.', 'catchlight-large': '파일이 너무 커서 열 수 없습니다.', 'catchlight-broken': '캐릭터 파일이 손상되었거나 읽을 수 없습니다.', 'catchlight-still': '이 캐릭터에는 영상에서 움직일 수 있는 컨트롤이 없습니다.', 'figure-lost': '그래픽 처리가 중단되었습니다. 영상을 다시 여세요.', 'no-face': '비디오에서 뚜렷한 얼굴을 찾지 못했습니다.', 'performance-long': '비디오가 10분을 넘습니다.', 'face-reader': '읽기를 시작할 수 없습니다. Studio를 다시 시작한 뒤 시도하세요.', 'reading-busy': '다른 비디오를 읽는 중입니다. 끝날 때까지 기다리세요.', 'action-lost': '내보낼 액션 중 없거나 읽을 수 없는 것이 있습니다. ‘액션 선택…’에서 다시 선택하세요.', 'sheet-full': '프레임이 너무 많아 한 장에 들어가지 않습니다. 프레임 레이트를 낮추거나 길이를 줄이세요.', 'words-long': '대사나 가사로 쓰기에는 파일이 너무 큽니다.', 'media-kind': '지원하지 않는 파일 형식입니다.', 'media-missing': '파일을 찾을 수 없습니다.', 'media-path': '파일을 찾을 수 없습니다.', 'media-large': '파일이 1 GB를 넘습니다.', 'not-a-sound': '소리를 읽을 수 없습니다.', 'not-a-picture': '이미지를 읽을 수 없습니다.', 'not-a-video': '비디오를 읽을 수 없습니다. H.264 MP4로 변환하세요.', 'film-not-one': '영상 파일이 아닙니다.', 'film-large': '영상 파일이 너무 큽니다.', 'film-broken': '영상 파일이 손상되었습니다.', 'figure-not-here': '이 영상의 피규어가 이 컴퓨터에 없습니다. 다른 피규어를 선택하거나 먼저 추가하세요.', 'not-a-film': '영상을 읽을 수 없습니다.', 'film-newer': '더 새로운 Studio에서 만든 영상입니다. 업데이트한 뒤 여세요.', 'no-sound': '비디오에 소리가 없습니다.', 'no-encoder': '이 시스템에서는 MP4를 인코딩할 수 없습니다.', stopped: '내보내기를 중지했습니다. 파일은 만들어지지 않았습니다.', stuck: '30초 동안 진행되지 않아 내보내기를 중지했습니다. 파일은 만들어지지 않았습니다. 다시 시도하세요.', 'no-voice': '먼저 음성을 추가하세요.', 'backing-only': '반주만으로는 입 모양을 생성할 수 없습니다. 별도의 음성이나 타이밍이 있는 가사(LRC)를 추가하세요.', 'figure-not-ready': '피규어가 준비되지 않았습니다. 표시된 뒤에 내보내세요.', busy: '내보내는 중입니다. 끝날 때까지 기다리세요.', 'the film was closed': '다른 영상을 열어 완료하지 못했습니다.', 'the figure was deleted': '피규어가 삭제되어 완료하지 못했습니다.', 'media-lost': '타임라인에 읽을 수 없는 미디어가 있습니다. 다시 추가하거나 구간을 삭제한 뒤 시도하세요.', 'no-lines': '먼저 음성을 추가하세요.', 'lines-busy': '음성을 추가하는 중입니다. 끝날 때까지 기다리세요.', 'table-astray': '맞는 항목이 없습니다. 표에 해당 파일 이름이 없고 행 수도 다릅니다.', 'too-long': '20분이 넘는 소리는 추가할 수 없습니다.', 'no-sound-encoder': '이 시스템에서는 소리가 있는 MP4를 인코딩할 수 없습니다. 시스템을 업데이트한 뒤 다시 시도하세요.' },
  agents: 'AI 연결', agentsHow: '파일이나 터미널을 사용할 수 있는 AI에 아래 안내를 붙여넣으면 AI가 스스로 연결합니다. 연결된 AI는 열려 있는 영상과 피규어를 보고 편집할 수 있으며, 모든 단계가 표시됩니다.', agentsAsk: 'AI용 안내 복사', agentsManual: '직접 추가', agentsNot: '피규어 삭제와 이미지 서비스를 이용한 다시 그리기에는 사용자의 확인이 필요합니다. AI는 영상을 삭제할 수 없습니다.',
  agentsWhere: { terminal: '터미널에서 실행', desktop: '설정 → 개발자 → 구성 편집에 추가한 뒤 다시 시작', codex: '~/.codex/config.toml에 추가', cursor: '~/.cursor/mcp.json에 추가' },
  agentsWords: (server, program, setups) => `Charamove Studio에 직접 연결해 주세요. 이 컴퓨터에 설치된 2.5D 캐릭터 편집기로, MCP(stdio)를 통해 AI가 캐릭터와 애니메이션을 보고 편집할 수 있습니다.

서버 이름: ${server}
명령: ${program}
인수: --mcp

현재 실행 중인 프로그램에 맞는 항목을 선택하세요. 목록에 없으면 그 프로그램의 MCP 설정 방법에 따라 추가하세요.

${setups}

요구 사항:
1. 쓰기 전에 기존 MCP 설정을 읽고 그 내용을 유지하세요.
2. ${server} 항목만 추가하세요. 같은 이름의 항목이 있으면 그것만 업데이트하고 다른 설정은 바꾸지 마세요.
3. 끝나면 무엇을 바꿨는지, 다시 시작해야 하는지 알려 주세요.
4. 연결한 뒤 get_project 도구를 호출하여 연결을 확인하세요. Charamove Studio가 열려 있어야 합니다.
`,
  agentsThere: who => `${who} 연결됨`, agentsWorking: who => `${who} 편집 중`, agentsCut: '연결이 끊겨 AI가 접근할 수 없습니다', agentsCutOff: '연결 끊기', agentsLetIn: '다시 연결', copy: '복사', copied: '복사했습니다', copyFor: name => `${name}용 복사`,
  dropSound: '놓으면 음성으로 추가합니다', dropEffect: '놓으면 효과음으로 추가합니다', dropBacking: '놓으면 반주로 추가합니다', dropFront: '놓으면 전경으로 추가합니다', dropPicture: '놓으면 배경으로 추가합니다', dropFirst: '먼저 영상을 만들거나 여세요',
  timeline: '타임라인', keyStep: '한 프레임 이동(선택한 구간 또는 재생 헤드)', keyStepFar: '열 프레임 이동',
}

const WORDS: Record<Language, Words> = { zh, ja, en, ko }
export let words = WORDS[language]
onLanguage(() => { words = WORDS[language] })

/** A time as one reads it, to a tenth of a second. */
export const clock = (time: number) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`

/** What a kind of move is called on its own: up and down are the head's or the eyes'; a face or a toggle of a character's own as `her` file calls it. */
export function kindName(kind: string, part?: string, her?: Pick<Can, 'own' | 'toggles'> | null): string {
  if (part === 'gaze' && kind === 'up') return words.gazeUp
  if (part === 'gaze' && kind === 'down') return words.gazeDown
  if (part === 'light' && kind !== 'wind') return copy.lights[kind as keyof typeof copy.lights] ?? kind
  const own = ownId(kind)
  if (own !== null && part === 'face') return faceName(own, her?.own?.find(({ id }) => id === own)?.labels, language)
  if (own !== null && part === 'toggle') return nameIn(own, her?.toggles?.find(({ id }) => id === own)?.labels, language)
  return words.kinds[kind] ?? copy.faces[kind] ?? copy.moves[kind as Tried] ?? kind
}

/** Why something does nothing on a character (figureRun.ts: whyNot), in words; `without`: all there is nothing for in it. */
export const whyNotSaid = (why: Why, without: readonly Lack[] = [why as Lack]): string => words.whyNot[why] ?? words.characterCannot(without)

/** Why one of the Market is not to be had; null when it is. */
export function marketStateLabel(state: string): string | null {
  if (state === 'plus_expired') return words.livlivPlusExpired
  if (state === 'removed') return words.livlivRemoved
  if (state === 'refunded') return words.livlivRefunded
  return null
}

/** What went wrong, in the page's words where it is something it knows. */
export function said(error: unknown): string | null {
  const text = error instanceof Error ? error.message : String(error)
  const newer = newerBy(text)
  if (newer !== null) return copy.newerStudio(newer, '')
  if (text.startsWith('livliv-state ')) return marketStateLabel(text.slice('livliv-state '.length))
  return words.errors[text] ?? copy.charaErrors[text] ?? livlivSaid(text)
}
