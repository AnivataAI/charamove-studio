// The words of the animation workspace, in the page's language (../copy.ts).

import type { Language } from '../copy'
import { language, onLanguage } from '../copy.ts'

const zh = {
  workspace: '工作区', figure: '形象', animation: '动画',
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
  her: '形象', pickHer: '选择形象', noFigures: '请先在「形象」中打开形象，或连接站点。', newer: '形象有新版本', takeNewer: '更新',
  openCharacter: '打开其他平台角色', characterFile: (maker: string) => `${maker} 角色`, characterHere: (ending: string) => `打开 .${ending} 文件…`, packageThere: '在「形象」中打开形象', dropCharacter: '松开以打开角色', removeCharacter: (name: string) => `移除「${name}」`, characterCannot: (parts: readonly string[]): string => `此角色不支持：${parts.map(part => zh.rows[part]).join('、')}。`,
  cast: '角色', shotOf: '对象', inShot: '其他角色', inShotWays: { in: '入镜', out: '不入镜' }, addCast: '添加角色', joinedUnseen: '已添加。当前镜头未拍到此角色，可在「镜头」中调整。', leaveCast: (name: string) => `移除「${name}」`, castHow: '选中后编辑其动作和口型。显示时段在时间轴的出场条上调整。', forward: '前移', backward: '后移', moveTo: (name: string) => `移到「${name}」`, showHere: '从此处出场', showAll: '全程出场', sharedVoice: '与其他角色共用。添加后单独使用。',
  siteOf: '站点',
  voice: '人声', voiceHow: '仅含说话或歌唱的音轨', backing: '伴奏', backingHow: '音乐，不影响口型', effect: '音效', effectHow: '从播放头处加入，可同时放多条',
  put: '添加…', swap: '更换…', takeOff: '移除',
  words: '台词或歌词', wordsPlace: '每行一句，支持 LRC 和 SRT。用于口型和字幕。', fromFile: '从文件…', reading: '读音', readingHow: '可直接修改', wordsLanguage: '语言', languages: { ja: '日文', zh: '中文', en: '英文' } as Record<string, string>,
  scenes: '代码画面', sceneNew: '新建', sceneOwn: '新画面', sceneSet: '画面设置', sceneNothing: '没有可调项', key: '记录关键帧', keyOff: '删除关键帧', keyUnread: '此项只取开始时的值。', sceneAim: '在画面上选取', sceneGoes: '跟随', sceneGoesNone: '画面', sceneGoesGone: '已移出影片', sceneNone: '无', scenePlace: '位置', sceneToggle: { off: '关', on: '开' }, opacity: '浓度', lightsHer: '打光', unlit: '未能读取光线。', only: '作用于', onlyAll: '全部角色', blend: '混合', blends: { 'normal': '正常', 'overlay': '叠加', 'soft-light': '柔光', 'screen': '滤色', 'add': '相加', 'multiply': '正片叠底' }, mask: '蒙版', masks: { none: '无', figures: '只在角色上', around: '避开角色', hair: '头发', face: '脸', clothes: '衣服', arms: '手臂', accessories: '饰品', picture: '图片…' }, sceneCode: '代码', sceneShow: '编辑', sceneTake: '应用', sceneAgain: '重新运行',
  kept: '模板', keptKeep: '存为模板', keptDone: '已存为模板', keptTake: '打开…', keptOpen: '打开画面文件', keptGive: '导出文件…', keptWhere: '选择导出位置', keptRemove: '移除', keptBack: '撤销移除', keptBackOf: (name: string) => `撤销移除「${name}」`, keptTaken: (name: string) => `已添加模板「${name}」`, dropScene: '松开以添加模板',
  sceneGroups: { behind: '背景', over: '特效', words: '歌词', camera: '运镜', cut: '转场' }, sceneNames: { flow: '流光', stars: '星空', petals: '花瓣', rain: '夜雨', grid: '网格', rays: '放射', spectrum: '频谱', glints: '光点', sung: '逐字', columns: '竖排', loom: '大字', orbit: '环绕', handheld: '手持', beat: '鼓点', drift: '摇曳', wipe: '色带', film: '胶片', focus: '背景虚化', ground: '地面影子', outline: '描边', cutout: '剪纸', pencil: '铅笔', mirrored: '倒影', clouded: '云中身影', dissolve: '溶解', push: '推移', rush: '变焦', glitch: '故障', lids: '眨眼' } as Record<string, string>,
  sceneWrong: (line: number | undefined, message: string) => `${line === undefined ? '' : `第 ${line} 行：`}${message}`, sceneOther: '代码已在别处更改，应用后覆盖该次更改。', sceneTroubles: { slow: '运行时间过长，已停止。', held: '上次窗口异常关闭时正在运行，已暂停。', room: '无法启动，请重试。' } as Record<string, string>,
  picture: '背景', addPicture: '添加背景…', addPictureFront: '添加前景图片或视频', pictureHow: '图片或视频，从播放头处开始', videoLong: (n: number) => `视频 ${n.toFixed(1)} 秒`, videoHow: '循环播放，不含声音', videoInto: '起始位置',
  draft: '生成初稿', draftHow: '按人声停顿生成头部、表情、手势和镜头；有伴奏时跟随节拍。手动更改的片段保留。',
  lively: '动作量', livelies: { 0.3: '少', 1: '中', 1.8: '多' } as Record<number, string>, another: '重新生成',
  mouth: '口型', fitMouth: '生成口型', fitting: '正在分析…',
  heardOnly: '没有台词，仅按声音生成，可能缺少闭口音（m、b、p）。', fitted: (n: number, captions: number) => `已生成 ${n} 个口型${captions ? `、${captions} 句字幕` : ''}。`, drafted: '已生成初稿。', space: '', draftedMusic: '已按音乐生成。没有人声，不含口型。',
  beats: '节拍', perMinute: (n: number) => `${n} BPM`, findBeats: '识别节拍', noBeats: '节拍不清晰，动作不跟随。', tickBeats: '播放节拍音（不导出）', inBar: '每小节拍数', barOf: (n: number) => `${n} 拍`,
  mends: { next: '小节后移一拍', half: '偏移半拍', twice: '速度加倍', slower: '速度减半' } as Record<string, string>, mendsHow: { next: '每小节第一拍后移一拍', half: '适用于节拍落在两拍之间', twice: '一拍计为两拍', slower: '两拍计为一拍' } as Record<string, string>,
  heardBeats: (n: number, drafted: boolean) => `已识别节拍：${n} BPM。${drafted ? '点击「重新生成」以应用。' : ''}`,
  addPerformance: '添加表演录像…', performanceHow: '从录像读取头、眼、眉、嘴的动作，仅在本机处理', readingFace: (n: number) => `正在读取 ${n}%`, mouths: { voice: '按人声', own: '按录像' },
  performed: (seconds: number, whole: number, unseen: number) => `已添加 ${seconds.toFixed(1)} 秒表演${whole > seconds + 0.1 ? `（录像共 ${whole.toFixed(1)} 秒）` : ''}。${unseen >= 0.5 ? `其中 ${unseen.toFixed(1)} 秒没有识别到人脸。` : ''}`, readingStopped: '已停止读取。',
  rows: { camera: '镜头', show: '出场', her: '动作', performance: '表演', head: '头部', body: '身体', face: '表情', gaze: '视线', motion: '曲线', gesture: '手势', light: '光和风', mouth: '口型', caption: '字幕', front: '前景', backdrop: '背景', voice: '人声', backing: '伴奏', effect: '音效' } as Record<string, string>,
  kinds: {
    'turn-left': '转左', 'turn-right': '转右', up: '抬头', down: '低头', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '头左倾', 'tilt-right': '头右倾', nod: '点头', shake: '摇头',
    curves: '曲线', 'lean-left': '左倾', 'lean-right': '右倾', forward: '前倾', back: '后仰', rise: '挺身', sink: '下沉', sway: '摇摆',
    smile: '微笑', beam: '眯眼笑', laugh: '大笑', angry: '生气', sad: '难过', surprised: '惊讶', blush: '脸红', shut: '闭眼', blink: '眨眼', open: '不眨眼', 'wink-left': '左眼眨', 'wink-right': '右眼眨', left: '左视', right: '右视',
    wave: '挥手', point: '指向', chest: '抚胸', chin: '托腮', wind: '风',
    a: '啊', i: '衣', u: '乌', e: '诶', o: '哦', closed: '闭', narrow: '丝', picture: '图', video: '视频', code: '画面', voice: '人声', backing: '伴奏',
  } as Record<string, string>,
  gazeUp: '上视', gazeDown: '下视',
  captions: '字幕', captionsHow: '按台词和人声对齐时间', captionsNone: '在「素材」中添加台词或歌词后可自动生成，也可逐句添加。', makeCaptions: '生成字幕', againCaptions: '重新生成', captioned: (n: number) => (n ? `已生成 ${n} 句字幕。` : '未生成字幕：台词与人声不匹配。'), addCaption: '添加字幕', newCaption: '新字幕', noCaptions: '全部移除', captionText: '内容', captionUnder: '译文', captionUnderHow: '小字，位于下方',
  captionsAs: '形式', captionsAre: { plain: '普通字幕', lettering: '动态文字' } as Record<string, string>, direction: '方向', directions: { free: '不限', lyricpv: '文字 PV', kinetic: '动感', wa: '和风', horror: '恐怖', pop: '流行', ballad: '抒情' } as Record<string, string>, design: '设计', takeOf: (n: number) => `第 ${n} 版`, takeBefore: '上一版', takeNext: '下一版',
  letteringPlace: '文字位置', letteringPlaces: { sides: '两侧', behind: '身后', front: '身前' } as Record<string, string>, letteringMuch: '强度', letteringStyle: '样式', asDesigned: '按设计', letteringColours: '配色', asStyled: '恢复', inks: { ground: '底色', text: '文字', accent: '强调' } as Record<string, string>,
  lineTake: '本句设计', strong: '主次', strongs: { usual: '普通', strong: '重点' } as Record<string, string>, lineLayout: '排版',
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
  motionOf: '控制项', controls: { turn: '左右转', up: '抬头低头', tilt: '歪头', lean: '左右倾', bend: '前后倾', rise: '起伏', lookX: '左右看', lookY: '上下看', lidLeft: '左眼睁开', lidRight: '右眼睁开', wide: '睁大', smile: '眼睛笑', lips: '嘴角', brows: '眉毛', blush: '脸红' } as Record<string, string>,
  fadeIn: '渐入', fadeOut: '渐出', ease: '缓动', eases: { soft: '柔和', crisp: '利落', even: '匀速' } as Record<string, string>, curve: '缓动曲线', curvePoint: (n: number) => `控制点 ${n}`, course: '时间', times: '次数', then: '结束后', thens: { back: '复位', hold: '保持' } as Record<string, string>, joining: '同部位动作', joinings: { over: '接替', together: '叠加' } as Record<string, string>, cutTo: '直接到位', cutTos: { none: '无', in: '开头', out: '结尾', both: '两端' } as Record<string, string>, gain: '音量', open: '张开', shape: '口型',
  size: '尺寸', sizes: { '1920x1080': '横屏', '1080x1920': '竖屏', '1080x1080': '方形' } as Record<string, string>, fps: '帧率', colour: '背景色', stands: '形象位置', standsUsual: '恢复默认', across: '左右', high: '上下', large: '大小', angle: '旋转', flip: '镜像', lies: '范围', liesAs: { fill: '铺满画面', free: '自由摆放' } as Record<string, string>, placing: '摆放', length: '片长', mouthSize: '口型幅度', mouthShift: '口型偏移', mouthShiftHow: '整体提前或延后（毫秒）',
  fileName: '文件名', filing: { open: (n: number) => `正在打开 ${n}%`, save: (n: number) => `正在保存 ${n}%` }, openStopped: '已停止打开。', saveStopped: '已停止保存，未生成文件。', openFilm: '打开…', saveFilm: '保存为文件…', dropFilm: '松开以打开作品', filmFile: '含声音、图片和视频，不含形象。', exportWhats: { film: '影片', picture: '当前画面', sheet: '逐帧拼图', cuts: '切点对照', file: '作品文件' } as Record<string, string>, until: '结束', everyFrames: '每几帧一格', sheetsAre: (cells: number, sheets: number) => `${cells} 格 · ${sheets} 张`, cutsAre: (cuts: number, beside: number) => `${cuts} 处切换，前后各 ${beside} 帧`, noCuts: '影片中没有切换。', folderName: '文件夹名', clarity: '清晰度', quality: '画质', qualities: { small: '小文件', standard: '标准', high: '高' }, atMost: (n: number) => `最大约 ${n} MB`, withSound: '包含声音', exportHint: '选择导出文件夹', exporting: (n: number) => `正在导出 ${n}%`, stop: '停止', exported: (path: string) => `已导出：${path}`, exportHow: '请勿最小化窗口，否则导出会变慢。',
  undone: (what: string) => `已撤销：${what}`, undoneOf: (who: string, what: string) => `已撤销 ${who} 的更改：${what}`,
  plan: '方案', planNow: '当前', planSeen: '预览内容', planTake: '放入此段', planChanged: '影片此段已有更改，默认不放入', planSay: '修改意见', planSayOf: (part: string) => `${part} 的修改意见`, planUnsay: '删除意见',
  planAway: '不采用', planIn: '放入', planTaken: '方案已放入时间轴',
  labels: { paste: '粘贴', duplicate: '再制', 'cut-out': '剪切', 'insert-time': '插入空白', 'remove-time': '删除时段', 'plan-part': '更改方案', lean: '更改倾斜', depth: '更改纵深', alone: '更改入镜角色', hand: '更改手持', beat: '更改节拍', 'plan-away': '不采用方案', 'plan-in': '放入方案', performance: '添加表演', join: '添加角色', leave: '移除角色', cast: '更改角色', figure: '更换形象', voice: '添加人声', backing: '添加伴奏', effect: '添加音效', picture: '添加背景', scene: '更换代码画面', code: '更改代码', draft: '生成初稿', mouth: '生成口型', captions: '生成字幕', caption: '更改字幕', shots: '生成镜头', shot: '更改镜头', beats: '更改节拍', add: '添加动作', move: '移动', change: '更改', remove: '删除', split: '分割', film: '更改画面', words: '更改台词', name: '重命名', lock: '锁定', undo: '撤销', redo: '重做' } as Record<string, string>,
  lost: (n: number) => `${n} 个片段无法读取，未载入。`, missing: '部分素材无法读取。',
  errors: { filing: '其他作品文件正在打开或保存，请稍候。', 'scene-not-one': '此文件不是画面文件。', 'scene-newer': '此画面需要更新版本的 Studio。', 'scene-large': '画面文件过大。', 'scene-stopped': '有代码画面无法运行，未生成文件。请修正或删除后重试。', 'figure-left': '该角色已移除，未添加表演。', 'livliv-not-one': '此文件不是 LivLiv 角色。', 'livliv-newer': '此角色需要更新版本的 Studio。', 'livliv-large': '角色文件过大，无法打开。', 'livliv-broken': '角色文件已损坏。', 'livliv-used': '有作品正在使用此角色，无法移除。', 'livliv-action': '此角色仅可用于动画，不可用于动作。', 'catchlight-not-one': '此文件不是 Catchlight 角色。', 'catchlight-older': '此角色文件格式过旧，请用新版 Catchlight 重新保存。', 'catchlight-newer': '此角色需要更新版本的 Studio。', 'catchlight-large': '角色文件过大，无法打开。', 'catchlight-broken': '角色文件已损坏，或无法读取。', 'catchlight-still': '此角色没有可用于动画的控制项，无法做动作。', 'figure-lost': '显卡中断，画面无法继续。请重新打开作品。', 'no-face': '录像中没有清晰的人脸。', 'performance-long': '录像超过 10 分钟。', 'face-reader': '读取程序无法启动，请重启 Studio 后重试。', 'reading-busy': '正在读取另一段录像，请等待完成。', 'action-lost': '同时导出的动作中有一个已丢失或无法读取。请在「选择动作…」中重新选择。', 'sheet-full': '帧数过多，单张图放不下。请降低帧率或缩短时长。', 'words-long': '文件过大，不是台词或歌词。', 'media-kind': '不支持此类文件。', 'media-missing': '找不到文件。', 'media-path': '找不到文件。', 'media-large': '文件超过 1 GB。', 'not-a-sound': '无法读取此音频。', 'not-a-picture': '无法读取此图片。', 'not-a-video': '无法读取此视频。请转换为 H.264 MP4。', 'film-not-one': '此文件不是作品文件。', 'film-large': '作品文件过大。', 'film-broken': '作品文件不完整。', 'figure-not-here': '此电脑上没有这部作品的形象。请选择其他形象，或先添加该形象。', 'not-a-film': '无法读取此作品。', 'film-newer': '此作品由更新版本的 Studio 创建，请更新后打开。', 'no-encoder': '此系统无法编码 MP4。', stopped: '已停止导出，未生成文件。', stuck: '导出超过 30 秒无进展，已停止，未生成文件。请重试。', 'no-voice': '请先添加人声。', 'backing-only': '仅有伴奏，无法生成口型。请添加单独的人声或带时间的歌词（LRC）。', 'figure-not-ready': '形象尚未就绪，请在画面显示后导出。', busy: '正在导出，请等待完成。', 'the film was closed': '已切换作品，操作未执行。', 'the figure was deleted': '形象已删除，操作未执行。', 'media-lost': '时间轴中有素材无法读取。请重新添加，或删除该片段后重试。', 'no-lines': '请先添加语音。', 'lines-busy': '正在添加语音，请等待完成。', 'table-astray': '无法对应：表中没有这些语音的文件名，行数与句数也不同。', 'too-long': '声音超过 20 分钟，无法添加。', 'no-sound-encoder': '此系统无法编码含声音的 MP4，请更新系统后重试。' } as Record<string, string>,
  agents: 'AI 协作', agentsHow: '将说明粘贴给能操作文件或终端的 AI，由其自行接入。接入后可查看和编辑当前作品与形象，每步操作均可见。', agentsAsk: '复制给 AI 的说明', agentsManual: '手动添加', agentsNot: '删除形象、保存到站点和重绘服务须经你确认。AI 无法删除作品。',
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
  dropSound: '松开以添加为人声', dropPicture: '松开以添加为背景', dropFirst: '请先新建或打开作品',
  timeline: '时间轴', keyStep: '移动一帧（选中片段或播放头）', keyStepFar: '移动十帧',
}
type Words = typeof zh

const ja: Words = {
  workspace: 'ワークスペース', figure: 'フィギュア', animation: 'アニメ',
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
  her: 'フィギュア', pickHer: 'フィギュアを選択', noFigures: '先に「フィギュア」でフィギュアを開くか、サイトに接続してください。', newer: '新しい版があります', takeNewer: '更新',
  openCharacter: '他のプラットフォームのキャラクターを開く', characterFile: maker => `${maker} キャラクター`, characterHere: ending => `.${ending} ファイルを開く…`, packageThere: '「フィギュア」でフィギュアを開く', dropCharacter: '離してキャラクターを開く', removeCharacter: name => `「${name}」を取り除く`, characterCannot: parts => `このキャラクターは${parts.map(part => ja.rows[part]).join('、')}に対応していません。`,
  cast: 'キャラクター', shotOf: '対象', inShot: 'ほかのキャラクター', inShotWays: { in: '映す', out: '映さない' }, addCast: 'キャラクターを追加', joinedUnseen: '追加しました。今のカットには映っていません。「カメラ」で調整できます。', leaveCast: name => `「${name}」を外す`, castHow: '選択して動きと口形を編集します。表示する時間はタイムラインの登場バーで調整します。', forward: '前へ', backward: '後ろへ', moveTo: name => `「${name}」へ移す`, showHere: 'ここから登場', showAll: '全編で登場', sharedVoice: '他のキャラクターと共用中。追加すると専用になります。',
  siteOf: 'サイト',
  voice: '声', voiceHow: '会話や歌声のみの音源', backing: '伴奏', backingHow: '音楽。口形には影響しません', effect: '効果音', effectHow: '再生位置に追加。複数を重ねられます',
  put: '追加…', swap: '変更…', takeOff: '削除',
  words: '台詞・歌詞', wordsPlace: '1 行に 1 文。LRC、SRT に対応。口形と字幕に使用します。', fromFile: 'ファイルから…', reading: '読み', readingHow: '直接修正できます', wordsLanguage: '言語', languages: { ja: '日本語', zh: '中国語', en: '英語' },
  scenes: 'コード映像', sceneNew: '新規', sceneOwn: '新しい映像', sceneSet: '映像の設定', sceneNothing: '設定項目なし', key: 'キーフレームを追加', keyOff: 'キーフレームを削除', keyUnread: '開始時の値だけが使われます。', sceneAim: '画面上で指定', sceneGoes: '追従', sceneGoesNone: '画面', sceneGoesGone: '作品にいません', sceneNone: 'なし', scenePlace: '位置', sceneToggle: { off: 'オフ', on: 'オン' }, opacity: '濃さ', lightsHer: '照明', unlit: '光を読み取れませんでした。', only: '対象', onlyAll: 'すべてのキャラクター', blend: '描画モード', blends: { 'normal': '通常', 'overlay': 'オーバーレイ', 'soft-light': 'ソフトライト', 'screen': 'スクリーン', 'add': '加算', 'multiply': '乗算' }, mask: 'マスク', masks: { none: 'なし', figures: 'キャラクターのみ', around: 'キャラクター以外', hair: '髪', face: '顔', clothes: '服', arms: '腕', accessories: 'アクセサリー', picture: '画像…' }, sceneCode: 'コード', sceneShow: '編集', sceneTake: '適用', sceneAgain: '再実行',
  kept: 'テンプレート', keptKeep: 'テンプレート保存', keptDone: '保存済み', keptTake: '開く…', keptOpen: 'コード映像のファイルを開く', keptGive: 'ファイルに書き出す…', keptWhere: '書き出し先を選択', keptRemove: '取り除く', keptBack: '元に戻す', keptBackOf: name => `「${name}」を元に戻す`, keptTaken: name => `テンプレート「${name}」を追加しました`, dropScene: '離してテンプレートに追加',
  sceneGroups: { behind: '背景', over: 'エフェクト', words: '歌詞', camera: 'カメラワーク', cut: 'トランジション' }, sceneNames: { flow: '流光', stars: '星空', petals: '花びら', rain: '夜の雨', grid: 'グリッド', rays: '放射', spectrum: 'スペクトル', glints: '光の粒', sung: '一文字ずつ', columns: '縦書き', loom: '大きな文字', orbit: 'リング', handheld: '手持ち', beat: 'ビート', drift: 'ゆらぎ', wipe: '色の帯', film: 'フィルム', focus: '背景ぼかし', ground: '地面の影', outline: '縁取り', cutout: '切り紙', pencil: '鉛筆', mirrored: '映り込み', clouded: '雲の中', dissolve: 'ディゾルブ', push: 'プッシュ', rush: 'ズーム', glitch: 'グリッチ', lids: 'まばたき' },
  sceneWrong: (line, message) => `${line === undefined ? '' : `${line} 行目：`}${message}`, sceneOther: 'コードは別の場所で変更されました。適用すると上書きします。', sceneTroubles: { slow: '時間がかかりすぎるため停止しました。', held: '前回ウィンドウが異常終了したときに実行中だったため、停止しています。', room: '開始できません。再試行してください。' },
  picture: '背景', addPicture: '背景を追加…', addPictureFront: '前景に画像・動画を追加', pictureHow: '画像または動画。再生位置から開始', videoLong: n => `動画 ${n.toFixed(1)} 秒`, videoHow: 'ループ再生、音声なし', videoInto: '開始位置',
  draft: '初稿を生成', draftHow: '声の切れ目に合わせて頭・表情・手・カメラを生成。伴奏があれば拍に合わせます。手動で変更した区間は保持します。',
  lively: '動きの量', livelies: { 0.3: '少', 1: '中', 1.8: '多' }, another: '再生成',
  mouth: '口形', fitMouth: '口形を生成', fitting: '解析中…',
  heardOnly: '台詞がないため、声のみで生成します。閉口音（m、b、p）が抜ける場合があります。', fitted: (n, captions) => `口形 ${n} 個${captions ? `、字幕 ${captions} 行` : ''}を生成しました。`, drafted: '初稿を生成しました。', space: '', draftedMusic: '音楽に合わせて生成しました。声がないため、口形は含みません。',
  beats: '拍', perMinute: n => `${n} BPM`, findBeats: '拍を検出', noBeats: '拍が不明瞭なため、動きは合わせません。', tickBeats: '拍の音を再生（書き出しには含みません）', inBar: '1小節の拍数', barOf: n => `${n} 拍子`,
  mends: { next: '小節を1拍後ろへ', half: '半拍ずらす', twice: '2倍', slower: '半分' }, mendsHow: { next: '小節の1拍目を1拍後ろへ移動', half: '検出した拍が拍の中間にある場合', twice: '1拍を2拍として数える', slower: '2拍を1拍として数える' },
  heardBeats: (n, drafted) => `拍を検出：${n} BPM。${drafted ? '「再生成」で反映します。' : ''}`,
  addPerformance: '演技の動画を追加…', performanceHow: '動画から頭・目・眉・口の動きを読み取ります。処理はこのパソコン内のみ', readingFace: n => `読み取り中 ${n}%`, mouths: { voice: '声に合わせる', own: '動画に合わせる' },
  performed: (seconds, whole, unseen) => `${seconds.toFixed(1)} 秒の演技を追加しました${whole > seconds + 0.1 ? `（動画は ${whole.toFixed(1)} 秒）` : ''}。${unseen >= 0.5 ? `うち ${unseen.toFixed(1)} 秒は顔を検出できませんでした。` : ''}`, readingStopped: '読み取りを中止しました。',
  rows: { camera: 'カメラ', show: '登場', her: '動き', performance: '演技', head: '頭', body: '体', face: '表情', gaze: '視線', motion: 'カーブ', gesture: '手', light: '光と風', mouth: '口形', caption: '字幕', front: '前景', backdrop: '背景', voice: '声', backing: '伴奏', effect: '効果音' },
  kinds: {
    'turn-left': '左向き', 'turn-right': '右向き', up: '上向き', down: '下向き', 'up-left': '左上', 'up-right': '右上', 'down-left': '左下', 'down-right': '右下', 'tilt-left': '左に傾げる', 'tilt-right': '右に傾げる', nod: 'うなずき', shake: '首振り',
    curves: 'カーブ', 'lean-left': '左傾き', 'lean-right': '右傾き', forward: '前傾', back: '後傾', rise: '伸び', sink: '沈み', sway: '揺れ',
    smile: '微笑み', beam: 'にっこり', laugh: '大笑い', angry: '怒り', sad: '悲しみ', surprised: '驚き', blush: '照れ', shut: '閉眼', blink: 'まばたき', open: 'まばたきなし', 'wink-left': '左ウインク', 'wink-right': '右ウインク', left: '左を見る', right: '右を見る',
    wave: '手を振る', point: '指さし', chest: '胸に手', chin: '頬杖', wind: '風',
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', closed: '閉', narrow: 'し', picture: '画像', video: '動画', code: '映像', voice: '声', backing: '伴奏',
  },
  gazeUp: '上を見る', gazeDown: '下を見る',
  captions: '字幕', captionsHow: '台詞と声に時間を合わせます', captionsNone: '「素材」に台詞や歌詞を追加すると自動生成できます。1 行ずつの追加も可能です。', makeCaptions: '字幕を生成', againCaptions: '再生成', captioned: n => (n ? `字幕を ${n} 行生成しました。` : '字幕を生成できません。台詞と声が合いません。'), addCaption: '字幕を追加', newCaption: '新しい字幕', noCaptions: 'すべて削除', captionText: '内容', captionUnder: '訳', captionUnderHow: '下に小さく',
  captionsAs: '形式', captionsAre: { plain: '通常の字幕', lettering: '文字アニメ' }, direction: '方向性', directions: { free: '指定なし', lyricpv: '文字 PV', kinetic: 'キネティック', wa: '和風', horror: 'ホラー', pop: 'ポップ', ballad: 'バラード' }, design: 'デザイン', takeOf: n => `第 ${n} 案`, takeBefore: '前の案', takeNext: '次の案',
  letteringPlace: '文字の位置', letteringPlaces: { sides: '左右', behind: '後ろ', front: '手前' }, letteringMuch: '強さ', letteringStyle: 'スタイル', asDesigned: '案のまま', letteringColours: '配色', asStyled: '元に戻す', inks: { ground: '背景', text: '文字', accent: '強調' },
  lineTake: 'この行の案', strong: '扱い', strongs: { usual: '通常', strong: '見せ場' }, lineLayout: 'レイアウト',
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
  motionOf: '動かす項目', controls: { turn: '左右の向き', up: '上下の向き', tilt: '傾げ', lean: '左右の傾き', bend: '前後の傾き', rise: '上下', lookX: '左右の視線', lookY: '上下の視線', lidLeft: '左目の開き', lidRight: '右目の開き', wide: '見開き', smile: '目の笑み', lips: '口角', brows: '眉', blush: '照れ' },
  fadeIn: '入り', fadeOut: '抜け', ease: '緩急', eases: { soft: '柔らか', crisp: '機敏', even: '一定' }, curve: '緩急の曲線', curvePoint: (n: number) => `制御点 ${n}`, course: '時間', times: '回数', then: '終了後', thens: { back: '戻る', hold: '保持' }, joining: '同じ部位の動き', joinings: { over: '入れ替え', together: '重ねる' }, cutTo: '瞬時に切替', cutTos: { none: 'なし', in: '始め', out: '終わり', both: '両端' }, gain: '音量', open: '開き', shape: '口形',
  size: 'サイズ', sizes: { '1920x1080': '横', '1080x1920': '縦', '1080x1080': '正方形' }, fps: 'フレームレート', colour: '背景色', stands: 'フィギュアの位置', standsUsual: '既定に戻す', across: '左右', high: '上下', large: '大きさ', angle: '回転', flip: '左右反転', lies: '範囲', liesAs: { fill: '画面全体', free: '自由配置' }, placing: '配置', length: '長さ', mouthSize: '口の開き', mouthShift: '口形のずれ', mouthShiftHow: '全体を前後にずらす（ミリ秒）',
  fileName: 'ファイル名', filing: { open: (n: number) => `開いています ${n}%`, save: (n: number) => `保存しています ${n}%` }, openStopped: '開く操作を中止しました。', saveStopped: '保存を中止しました。ファイルは作成していません。', openFilm: '開く…', saveFilm: 'ファイルに保存…', dropFilm: 'ドロップして作品を開く', filmFile: '音声・画像・動画を含みます。フィギュアは含みません。', exportWhats: { film: '動画', picture: '現在の画面', sheet: 'コマ一覧', cuts: '切替の前後', file: '作品ファイル' }, until: '終了', everyFrames: '間隔（フレーム）', sheetsAre: (cells, sheets) => `${cells} コマ · ${sheets} 枚`, cutsAre: (cuts, beside) => `切替 ${cuts} か所、前後 ${beside} フレームずつ`, noCuts: '切り替わりがありません。', folderName: 'フォルダ名', clarity: '解像度', quality: '画質', qualities: { small: '軽量', standard: '標準', high: '高' }, atMost: n => `最大約 ${n} MB`, withSound: '音声を含む', exportHint: '書き出し先のフォルダを選択', exporting: n => `書き出し中 ${n}%`, stop: '中止', exported: path => `書き出しました：${path}`, exportHow: 'ウィンドウを最小化すると遅くなります。',
  undone: what => `取り消しました：${what}`, undoneOf: (who, what) => `${who} の「${what}」を取り消しました`,
  plan: '構成案', planNow: '現在', planSeen: '表示する内容', planTake: 'この部分を採用', planChanged: '動画側に変更があるため、初期設定では対象外', planSay: '修正の要望', planSayOf: part => `${part} の修正の要望`, planUnsay: '要望を削除',
  planAway: '採用しない', planIn: '採用', planTaken: '構成案をタイムラインに反映しました',
  labels: { paste: 'ペースト', duplicate: '複製', 'cut-out': 'カット', 'insert-time': '空白の挿入', 'remove-time': '範囲の削除', 'plan-part': '構成案の変更', lean: '傾きの変更', depth: '奥行きの変更', alone: '映すキャラクターの変更', hand: '手持ちの変更', beat: '拍の変更', 'plan-away': '構成案の不採用', 'plan-in': '構成案の採用', performance: '演技の追加', join: 'キャラクターの追加', leave: 'キャラクターの削除', cast: 'キャラクターの変更', figure: 'フィギュアの変更', voice: '声の追加', backing: '伴奏の追加', effect: '効果音の追加', picture: '背景の追加', scene: 'コード映像の変更', code: 'コードの変更', draft: '初稿の生成', mouth: '口形の生成', captions: '字幕の生成', caption: '字幕の変更', shots: 'カメラの生成', shot: 'カットの変更', beats: '拍の変更', add: '動きの追加', move: '移動', change: '変更', remove: '削除', split: '分割', film: '画面の変更', words: '台詞の変更', name: '名前の変更', lock: 'ロック', undo: '取り消し', redo: 'やり直し' },
  lost: n => `${n} 個の区間を読み込めませんでした。`, missing: '一部の素材を読み込めません。',
  errors: { filing: '別の作品ファイルを処理中です。しばらくお待ちください。', 'scene-not-one': 'コード映像のファイルではありません。', 'scene-newer': 'このコード映像には新しい版の Studio が必要です。', 'scene-large': 'コード映像のファイルが大きすぎます。', 'scene-stopped': '実行できないコード映像があるため、ファイルは作成していません。修正または削除して再試行してください。', 'figure-left': 'このキャラクターは外されたため、演技は追加されませんでした。', 'livliv-not-one': 'LivLiv キャラクターのファイルではありません。', 'livliv-newer': 'このキャラクターには新しい版の Studio が必要です。', 'livliv-large': 'ファイルが大きすぎて開けません。', 'livliv-broken': 'キャラクターのファイルが壊れています。', 'livliv-used': '作品で使用中のため取り除けません。', 'livliv-action': 'このキャラクターは動画専用です。アクションには使えません。', 'catchlight-not-one': 'Catchlight キャラクターのファイルではありません。', 'catchlight-older': 'ファイルの形式が古すぎます。新しい Catchlight で保存し直してください。', 'catchlight-newer': 'このキャラクターには新しい版の Studio が必要です。', 'catchlight-large': 'ファイルが大きすぎて開けません。', 'catchlight-broken': 'ファイルが壊れているか、読み込めません。', 'catchlight-still': '動画で動かせるコントロールがありません。', 'figure-lost': 'グラフィックスが中断しました。作品を開き直してください。', 'no-face': '動画に顔がはっきり写っていません。', 'performance-long': '動画が 10 分を超えています。', 'face-reader': '読み取りを開始できません。Studio を再起動してください。', 'reading-busy': '別の動画を読み取っています。完了までお待ちください。', 'action-lost': 'まとめて書き出すアクションの 1 つが見つからないか、読み込めません。「選択…」で選び直してください。', 'sheet-full': 'フレームが多く 1 枚に収まりません。フレームレートを下げるか、短くしてください。', 'words-long': 'ファイルが大きすぎます。台詞や歌詞ではありません。', 'media-kind': '未対応のファイル形式です。', 'media-missing': 'ファイルが見つかりません。', 'media-path': 'ファイルが見つかりません。', 'media-large': 'ファイルが 1 GB を超えています。', 'not-a-sound': '音声を読み込めません。', 'not-a-picture': '画像を読み込めません。', 'not-a-video': '動画を読み込めません。H.264 の MP4 に変換してください。', 'film-not-one': '作品ファイルではありません。', 'film-large': '作品ファイルが大きすぎます。', 'film-broken': '作品ファイルが破損しています。', 'figure-not-here': 'この作品のフィギュアがこのパソコンにありません。別のフィギュアを選択するか、先に追加してください。', 'not-a-film': '作品を読み込めません。', 'film-newer': '新しい版の Studio で作成された作品です。更新してから開いてください。', 'no-encoder': 'このシステムでは MP4 を作成できません。', stopped: '書き出しを中止しました。ファイルは作成していません。', stuck: '30 秒以上進まないため、書き出しを停止しました。ファイルは作成していません。再試行してください。', 'no-voice': '先に声を追加してください。', 'backing-only': '伴奏のみでは口形を生成できません。声のみの音源、または時間つきの歌詞（LRC）を追加してください。', 'figure-not-ready': 'フィギュアを準備中です。表示後に書き出してください。', busy: '書き出し中です。完了までお待ちください。', 'the film was closed': '作品が切り替わったため、実行していません。', 'the figure was deleted': 'フィギュアが削除されたため、実行していません。', 'media-lost': 'タイムラインに読み込めない素材があります。追加し直すか、区間を削除して再試行してください。', 'no-lines': '先に音声を追加してください。', 'lines-busy': '音声を追加中です。完了までお待ちください。', 'table-astray': '対応しません。表に音声のファイル名がなく、行数も台詞の数と異なります。', 'too-long': '20 分を超える音声は追加できません。', 'no-sound-encoder': 'このシステムでは音声つき MP4 を作成できません。更新後に再試行してください。' },
  agents: 'AI 連携', agentsHow: 'ファイルやターミナルを操作できる AI に説明を貼り付けると、AI が自分で接続します。接続後は開いている作品とフィギュアの参照と編集が可能です。すべての操作を確認できます。', agentsAsk: 'AI への説明をコピー', agentsManual: '手動で追加', agentsNot: 'フィギュアの削除、サイトへの保存、描き直しサービスの利用には確認が必要です。作品の削除はできません。',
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
  dropSound: '離して声として追加', dropPicture: '離して背景として追加', dropFirst: '先に作品を作成または開いてください',
  timeline: 'タイムライン', keyStep: '1 フレーム移動（選択した区間または再生位置）', keyStepFar: '10 フレーム移動',
}

const en: Words = {
  workspace: 'Workspace', figure: 'Figure', animation: 'Animation',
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
  her: 'Figure', pickHer: 'Choose figure', noFigures: 'Open a figure under Figure, or connect a site.', newer: 'Newer version available', takeNewer: 'Update',
  openCharacter: 'Open character from another platform', characterFile: maker => `${maker} character`, characterHere: ending => `Open .${ending} file…`, packageThere: 'Open a figure under Figure', dropCharacter: 'Release to open the character', removeCharacter: name => `Remove ${name}`, characterCannot: parts => `Not available for this character: ${parts.map(part => en.rows[part]).join(', ')}.`,
  cast: 'Characters', shotOf: 'Of', inShot: 'Others', inShotWays: { in: 'In shot', out: 'Left out' }, addCast: 'Add character', joinedUnseen: 'Added. The current shot does not show this character; adjust it under Camera.', leaveCast: name => `Remove “${name}”`, castHow: 'Select one to edit their moves and mouth. Their bar on the timeline sets when they are on screen.', forward: 'Forward', backward: 'Backward', moveTo: name => `Move to “${name}”`, showHere: 'On screen from here', showAll: 'On screen throughout', sharedVoice: 'Shared with the others. Add one to use it alone.',
  siteOf: 'Site',
  voice: 'Voice', voiceHow: 'Speech or singing only', backing: 'Backing', backingHow: 'Music; does not affect the mouth', effect: 'Sound effects', effectHow: 'Added at the playhead, as many at once as you like',
  put: 'Add…', swap: 'Change…', takeOff: 'Remove',
  words: 'Lines or lyrics', wordsPlace: 'One sentence per line; LRC and SRT supported. Used for mouth and captions.', fromFile: 'From file…', reading: 'Reading', readingHow: 'Editable', wordsLanguage: 'Language', languages: { ja: 'Japanese', zh: 'Chinese', en: 'English' },
  scenes: 'Code scenes', sceneNew: 'New', sceneOwn: 'New scene', sceneSet: 'Settings', sceneNothing: 'Nothing to adjust', key: 'Add keyframe', keyOff: 'Remove keyframe', keyUnread: 'Only its first value is used.', sceneAim: 'Pick on the picture', sceneGoes: 'Follows', sceneGoesNone: 'Picture', sceneGoesGone: 'Not in the film', sceneNone: 'None', scenePlace: 'Position', sceneToggle: { off: 'Off', on: 'On' }, opacity: 'Opacity', lightsHer: 'Lighting', unlit: 'Its light could not be read.', only: 'Applies to', onlyAll: 'All characters', blend: 'Blend', blends: { 'normal': 'Normal', 'overlay': 'Overlay', 'soft-light': 'Soft light', 'screen': 'Screen', 'add': 'Add', 'multiply': 'Multiply' }, mask: 'Mask', masks: { none: 'None', figures: 'Characters only', around: 'Around characters', hair: 'Hair', face: 'Face', clothes: 'Clothes', arms: 'Arms', accessories: 'Accessories', picture: 'Picture…' }, sceneCode: 'Code', sceneShow: 'Edit', sceneTake: 'Apply', sceneAgain: 'Run again',
  kept: 'Templates', keptKeep: 'Save template', keptDone: 'Saved', keptTake: 'Open…', keptOpen: 'Open scene file', keptGive: 'Export file…', keptWhere: 'Choose where to export', keptRemove: 'Remove', keptBack: 'Undo removal', keptBackOf: name => `Undo removal of ${name}`, keptTaken: name => `Template added: ${name}`, dropScene: 'Release to add the template',
  sceneGroups: { behind: 'Backdrops', over: 'Effects', words: 'Lyrics', camera: 'Camera moves', cut: 'Transitions' }, sceneNames: { flow: 'Flow', stars: 'Stars', petals: 'Petals', rain: 'Rain', grid: 'Grid', rays: 'Rays', spectrum: 'Spectrum', glints: 'Glints', sung: 'Karaoke', columns: 'Vertical', loom: 'Large', orbit: 'Orbit', handheld: 'Handheld', beat: 'Beat', drift: 'Drift', wipe: 'Bands', film: 'Film', focus: 'Blur behind', ground: 'Ground shadow', outline: 'Outline', cutout: 'Paper cutout', pencil: 'Pencil', mirrored: 'Reflection', clouded: 'In the clouds', dissolve: 'Dissolve', push: 'Push', rush: 'Zoom', glitch: 'Glitch', lids: 'Blink' },
  sceneWrong: (line, message) => `${line === undefined ? '' : `Line ${line}: `}${message}`, sceneOther: 'The code was changed elsewhere. Applying overwrites that change.', sceneTroubles: { slow: 'Took too long and was stopped.', held: 'Paused: it was running when the window last failed.', room: 'Cannot start. Retry.' },
  picture: 'Backdrop', addPicture: 'Add backdrop…', addPictureFront: 'Add picture or video in front', pictureHow: 'Picture or video, from the playhead', videoLong: n => `Video, ${n.toFixed(1)} s`, videoHow: 'Loops, no sound', videoInto: 'Start at',
  draft: 'Generate draft', draftHow: 'Generates head, face, hands and camera from pauses in the voice, and on the beat with backing. Manual changes are kept.',
  lively: 'Movement', livelies: { 0.3: 'Low', 1: 'Medium', 1.8: 'High' }, another: 'Regenerate',
  mouth: 'Mouth', fitMouth: 'Generate mouth', fitting: 'Analysing…',
  heardOnly: 'No text; generated from sound only and may miss closed lips (m, b, p).', fitted: (n, captions) => `Generated ${n} mouth shapes${captions ? ` and ${captions} captions` : ''}.`, drafted: 'Draft generated.', space: ' ', draftedMusic: 'Generated from the music. No voice, so no mouth shapes.',
  beats: 'Beat', perMinute: n => `${n} BPM`, findBeats: 'Detect beat', noBeats: 'Beat unclear; moves do not follow it.', tickBeats: 'Beat click (not exported)', inBar: 'Beats per bar', barOf: n => `${n} per bar`,
  mends: { next: 'Bar +1 beat', half: 'Shift ½ beat', twice: 'Double', slower: 'Halve' }, mendsHow: { next: 'Moves the first beat of each bar one beat later', half: 'For beats detected between the real ones', twice: 'Counts one beat as two', slower: 'Counts two beats as one' },
  heardBeats: (n, drafted) => `Beat detected: ${n} BPM.${drafted ? ' Choose “Regenerate” to apply.' : ''}`,
  addPerformance: 'Add performance video…', performanceHow: 'Reads head, eyes, brows and mouth from a video, on this computer only', readingFace: n => `Reading ${n}%`, mouths: { voice: 'From voice', own: 'From video' },
  performed: (seconds, whole, unseen) => `Added ${seconds.toFixed(1)} s of performance${whole > seconds + 0.1 ? ` (the video is ${whole.toFixed(1)} s)` : ''}.${unseen >= 0.5 ? ` No face found for ${unseen.toFixed(1)} s of it.` : ''}`, readingStopped: 'Reading stopped.',
  rows: { camera: 'Camera', show: 'On screen', her: 'Moves', performance: 'Performance', head: 'Head', body: 'Body', face: 'Face', gaze: 'Gaze', motion: 'Curves', gesture: 'Hands', light: 'Light', mouth: 'Mouth', caption: 'Captions', front: 'Foreground', backdrop: 'Backdrop', voice: 'Voice', backing: 'Backing', effect: 'Effects' },
  kinds: {
    'turn-left': 'Turn left', 'turn-right': 'Turn right', up: 'Up', down: 'Down', 'up-left': 'Up left', 'up-right': 'Up right', 'down-left': 'Down left', 'down-right': 'Down right', 'tilt-left': 'Tilt left', 'tilt-right': 'Tilt right', nod: 'Nod', shake: 'Shake',
    curves: 'Curves', 'lean-left': 'Lean left', 'lean-right': 'Lean right', forward: 'Forward', back: 'Back', rise: 'Rise', sink: 'Sink', sway: 'Sway',
    smile: 'Smile', beam: 'Beam', laugh: 'Laugh', angry: 'Angry', sad: 'Sad', surprised: 'Surprised', blush: 'Blush', shut: 'Eyes shut', blink: 'Blink', open: 'No blinking', 'wink-left': 'Wink left', 'wink-right': 'Wink right', left: 'Look left', right: 'Look right',
    wave: 'Wave', point: 'Point', chest: 'Hand on chest', chin: 'Chin on hand', wind: 'Wind',
    a: 'A', i: 'I', u: 'U', e: 'E', o: 'O', closed: 'Shut', narrow: 'S', picture: 'Picture', video: 'Video', code: 'Scene', voice: 'Voice', backing: 'Backing',
  },
  gazeUp: 'Look up', gazeDown: 'Look down',
  captions: 'Captions', captionsHow: 'Timed to the text and voice', captionsNone: 'Add lines or lyrics under “Source” to generate captions, or add them one by one.', makeCaptions: 'Generate captions', againCaptions: 'Regenerate', captioned: n => (n ? `Generated ${n} captions.` : 'No captions generated: text and voice do not match.'), addCaption: 'Add caption', newCaption: 'New caption', noCaptions: 'Remove all', captionText: 'Text', captionUnder: 'Translation', captionUnderHow: 'Smaller, below',
  captionsAs: 'Type', captionsAre: { plain: 'Captions', lettering: 'Kinetic type' }, direction: 'Direction', directions: { free: 'Any', lyricpv: 'Lyric video', kinetic: 'Kinetic', wa: 'Japanese', horror: 'Horror', pop: 'Pop', ballad: 'Ballad' }, design: 'Design', takeOf: n => `No. ${n}`, takeBefore: 'Previous design', takeNext: 'Next design',
  letteringPlace: 'Text position', letteringPlaces: { sides: 'Beside', behind: 'Behind', front: 'In front' }, letteringMuch: 'Intensity', letteringStyle: 'Style', asDesigned: 'As designed', letteringColours: 'Colours', asStyled: 'Reset', inks: { ground: 'Background', text: 'Text', accent: 'Accent' },
  lineTake: 'This line', strong: 'Emphasis', strongs: { usual: 'Normal', strong: 'Key line' }, lineLayout: 'Layout',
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
  motionOf: 'Controls', controls: { turn: 'Turn', up: 'Up, down', tilt: 'Tilt', lean: 'Lean', bend: 'Bend', rise: 'Rise', lookX: 'Look aside', lookY: 'Look up', lidLeft: 'Left eye', lidRight: 'Right eye', wide: 'Wide eyes', smile: 'Eye smile', lips: 'Lips', brows: 'Brows', blush: 'Blush' },
  fadeIn: 'In', fadeOut: 'Out', ease: 'Easing', eases: { soft: 'Soft', crisp: 'Crisp', even: 'Even' }, curve: 'Easing curve', curvePoint: (n: number) => `Control point ${n}`, course: 'Time', times: 'Count', then: 'At the end', thens: { back: 'Return', hold: 'Hold' }, joining: 'With moves of the same part', joinings: { over: 'Replace', together: 'Combine' }, cutTo: 'Hard cut', cutTos: { none: 'None', in: 'Start', out: 'End', both: 'Both' }, gain: 'Volume', open: 'Open', shape: 'Shape',
  size: 'Size', sizes: { '1920x1080': 'Wide', '1080x1920': 'Tall', '1080x1080': 'Square' }, fps: 'Frame rate', colour: 'Background', stands: 'Figure position', standsUsual: 'Use default', across: 'X', high: 'Y', large: 'Size', angle: 'Rotation', flip: 'Mirror', lies: 'Area', liesAs: { fill: 'Fill frame', free: 'Free' }, placing: 'Placement', length: 'Length', mouthSize: 'Mouth size', mouthShift: 'Mouth offset', mouthShiftHow: 'Shift all earlier or later (ms)',
  fileName: 'File name', filing: { open: (n: number) => `Opening ${n}%`, save: (n: number) => `Saving ${n}%` }, openStopped: 'Opening stopped.', saveStopped: 'Saving stopped. No file was created.', openFilm: 'Open…', saveFilm: 'Save as file…', dropFilm: 'Drop to open the film', filmFile: 'With its sounds, pictures and videos, without the figures.', exportWhats: { film: 'Video', picture: 'This frame', sheet: 'Contact sheet', cuts: 'Cuts', file: 'Film file' }, until: 'End', everyFrames: 'Every (frames)', sheetsAre: (cells, sheets) => `${cells} frames · ${sheets} ${sheets === 1 ? 'sheet' : 'sheets'}`, cutsAre: (cuts, beside) => `${cuts} ${cuts === 1 ? 'cut' : 'cuts'}, ${beside} frames on each side`, noCuts: 'Nothing is cut in this film.', folderName: 'Folder name', clarity: 'Resolution', quality: 'Quality', qualities: { small: 'Small file', standard: 'Standard', high: 'High' }, atMost: n => `Up to about ${n} MB`, withSound: 'With sound', exportHint: 'Choose export folder', exporting: n => `Exporting ${n}%`, stop: 'Stop', exported: path => `Exported: ${path}`, exportHow: 'Minimising the window slows the export.',
  undone: what => `Undone: ${what}`, undoneOf: (who, what) => `Undid ${who}’s change: ${what}`,
  plan: 'Plan', planNow: 'Current', planSeen: 'What is shown', planTake: 'Include this part', planChanged: 'Changed in the film; left out by default', planSay: 'What to change', planSayOf: part => `What to change in ${part}`, planUnsay: 'Delete request',
  planAway: 'Discard', planIn: 'Apply', planTaken: 'Plan applied to the timeline',
  labels: { paste: 'paste', duplicate: 'duplicate', 'cut-out': 'cut', 'insert-time': 'insert blank', 'remove-time': 'delete range', 'plan-part': 'change plan', lean: 'change tilt', depth: 'change depth', alone: 'change who is in shot', hand: 'change handheld', beat: 'change beat follow', 'plan-away': 'discard plan', 'plan-in': 'apply plan', performance: 'add performance', join: 'add character', leave: 'remove character', cast: 'change character', beats: 'change beat', figure: 'change figure', voice: 'add voice', backing: 'add backing', effect: 'add sound effect', picture: 'add backdrop', scene: 'set code scene', code: 'change code', draft: 'generate draft', mouth: 'generate mouth', captions: 'generate captions', caption: 'change caption', shots: 'generate shots', shot: 'change shot', add: 'add move', move: 'move', change: 'change', remove: 'delete', split: 'split', film: 'change picture', words: 'change lines', name: 'rename', lock: 'lock', undo: 'undo', redo: 'redo' },
  lost: n => `${n} segments could not be read and were not loaded.`, missing: 'Some media cannot be read.',
  errors: { filing: 'Another film file is being opened or saved. Please wait.', 'scene-not-one': 'Not a scene file.', 'scene-newer': 'This scene needs a newer Studio.', 'scene-large': 'The scene file is too large.', 'scene-stopped': 'A code scene cannot run. No file was created. Fix or delete it, then retry.', 'figure-left': 'This character was removed. No performance was added.', 'livliv-not-one': 'Not a LivLiv character.', 'livliv-newer': 'This character needs a newer Studio.', 'livliv-large': 'The file is too large to open.', 'livliv-broken': 'The character’s file is damaged.', 'livliv-used': 'A film uses this character; it cannot be removed.', 'livliv-action': 'This character is for films, not for actions.', 'catchlight-not-one': 'Not a Catchlight character.', 'catchlight-older': 'The file’s format is too old. Save it again in a newer Catchlight.', 'catchlight-newer': 'This character needs a newer Studio.', 'catchlight-large': 'The file is too large to open.', 'catchlight-broken': 'The character’s file is damaged or cannot be read.', 'catchlight-still': 'This character has no controls that a film can move.', 'figure-lost': 'The graphics were interrupted. Open the film again.', 'no-face': 'No clear face in this video.', 'performance-long': 'Video is longer than 10 minutes.', 'face-reader': 'Cannot start reading. Restart Studio and retry.', 'reading-busy': 'Another video is being read. Wait until it is done.', 'action-lost': 'An action in the export is missing or unreadable. Choose them again under “Choose…”.', 'sheet-full': 'Too many frames for one picture. Lower the frame rate or shorten it.', 'words-long': 'File too large for lines or lyrics.', 'media-kind': 'Unsupported file type.', 'media-missing': 'File not found.', 'media-path': 'File not found.', 'media-large': 'File exceeds 1 GB.', 'not-a-sound': 'Cannot read this sound.', 'not-a-picture': 'Cannot read this picture.', 'not-a-video': 'Cannot read this video. Convert it to H.264 MP4.', 'film-not-one': 'Not a film file.', 'film-large': 'The film file is too large.', 'film-broken': 'The film file is damaged.', 'figure-not-here': 'The figure of this film is not on this computer. Choose another, or add it first.', 'not-a-film': 'Cannot read this film.', 'film-newer': 'Made with a newer Studio. Update to open it.', 'no-encoder': 'This system cannot encode MP4.', stopped: 'Export stopped. No file was created.', stuck: 'No progress for 30 seconds; export stopped. No file was created. Retry.', 'no-voice': 'Add a voice first.', 'backing-only': 'Backing alone cannot generate a mouth. Add a separate voice or timed lyrics (LRC).', 'figure-not-ready': 'The figure is not ready. Export once it is shown.', busy: 'Exporting. Wait until it is done.', 'the film was closed': 'Another film was opened; not done.', 'the figure was deleted': 'The figure was deleted; not done.', 'media-lost': 'Unreadable media on the timeline. Add it again or delete the segment, then retry.', 'no-lines': 'Add voices first.', 'lines-busy': 'Adding voices. Wait until it is done.', 'table-astray': 'No match: the table has none of these file names, and the number of rows differs.', 'too-long': 'Sounds over 20 minutes cannot be added.', 'no-sound-encoder': 'This system cannot encode MP4 with sound. Update it and retry.' },
  agents: 'AI access', agentsHow: 'Paste the instructions to an AI that can use files or a terminal; it connects itself. It can then see and edit the open film and figure. Every step is visible.', agentsAsk: 'Copy instructions for AI', agentsManual: 'Add manually', agentsNot: 'Deleting a figure, saving to the site and using the redraw service need your confirmation. It cannot delete films.',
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
  dropSound: 'Release to add as voice', dropPicture: 'Release to add as backdrop', dropFirst: 'Create or open a film first',
  timeline: 'Timeline', keyStep: 'Move one frame (selected segment or playhead)', keyStepFar: 'Move ten frames',
}

const WORDS: Record<Language, Words> = { zh, ja, en }
export let words = WORDS[language]
onLanguage(() => { words = WORDS[language] })

/** A time as one reads it, to a tenth of a second. */
export const clock = (time: number) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`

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
