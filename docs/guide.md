# User guide

This guide describes the main features of Charamove Studio. For what it is and how to install it, see the [README](../README.md).

- [The window](#the-window)
- [Figures](#figures): [open](#open-and-manage), [edit](#edit), [split](#split), [add](#add), [bones](#bones), [redraw](#redraw), [look over](#look-the-figure-over), [versions](#save-and-versions), [export](#export-a-figure)
- [Animation](#animation): [source](#source), [first draft](#first-draft), [timeline](#timeline), [several characters](#several-characters), [camera](#camera), [captions](#captions), [performance](#performance), [code scenes](#code-scenes), [export](#export-a-video)
- [Game assets](#game-assets): [actions](#actions), [dialogue](#dialogue)
- [Notes and AI access](#notes-and-ai-access)
- [Characters from other platforms](#characters-from-other-platforms)

## The window

The switch at the top left chooses between **Figure** and **Animation**. The list is on the left, the tools are on the right, and both panels can be folded. Drag the inner edge of a panel to change its width; double-click it for the usual width.

- Undo and redo every change with ⌘Z and ⇧⌘Z. On Windows and Linux, use Ctrl in place of ⌘ throughout.
- ⌘/ lists all shortcuts. ⌘, opens the settings.
- When there is a newer version, **Update** appears at the top. It is downloaded when you ask for it and put in place when you restart the app; your figures, films and unsaved changes stay, but not brush strokes that are not a piece yet. Settings › About checks for one at any time.
- To sign in to your Anivata account, open settings and choose **Sign in**. Your browser opens automatically. Check that the code matches the one in Studio and that CharaMove Studio asks to read your profile and points. Allow access and return to Studio. If the browser didn't open, choose **Copy code and reopen page**. If asked, enter the code within 10 minutes. Close the code window to cancel. Settings shows your profile picture, name and available points.
- On your own device you can choose to stay signed in when you approve access in your browser. Studio uses the system keychain to restore your sign-in when it starts and renews it while you work. After 90 days without renewal, sign in again. If the keychain is unavailable, renewal lasts only until you close Studio. A temporary sign-in ends when it expires or when you close Studio.
- Choose **Sign out** to end this sign-in. If Studio cannot notify Anivata, revoke it in **Connected apps** on the website. If Studio cannot confirm a renewal, sign out and sign in again.
- To open a figure sent from the Anivata website, choose **Receive a figure from Anivata** in settings. Match this sign-in's six-character code to the destination on the website. Check the task number, then confirm within five minutes of sending. Each figure can be received once. Studio checks for a delivery only when you ask.
- Right-click a figure, version, piece, joint, film, segment or picture to see its actions.
- The app is in English, Chinese and Japanese, and has a light and a dark appearance.

## Figures

A figure is made of **pieces**, such as a necklace or a blouse. Each piece is drawn on one or more **layers**, which are pictures stacked in order.

### Open and manage

Choose **Open › Open figure or project…** and select a `.chara` file, or drop the file on the window. A `.chara` file holds a figure in the **Charamove** format. A figure can also be a folder with `manifest.json` and `atlas.png`: choose **Open › Open figure folder…**, or drop the folder. The figure is copied into the app's library, and the original stays as it was.

To receive a figure from your personal space in Anivata, sign in to Studio first. On the website, send the finished figure to this Studio session. In Studio, choose **Settings › Connections › Receive a figure from Anivata**. Check the first nine characters of the job ID and choose **Confirm import**. Studio adds the figure to your local library and opens it.

If you see several Studio sessions on the website, choose **Receive a figure from Anivata** first. Match the six characters shown after **This session** to the session on the website.

Each session holds only the latest transfer, for up to five minutes. Each transfer can be received once. If the download stops, send the figure again from the website. For packages over 256 MiB, download the `.chara` file and open it manually.

Some other programs use `.chara` for files of their own. Those cannot be opened here. A figure made in a newer way than this version of the app knows is not opened either: the app says that it has to be updated.

The ⋯ beside a figure renames, hides or deletes it. Hidden figures are restored from the end of the list. Deleting is permanent and asks first; versions that a film or another figure still needs are kept.

To edit a figure that was already edited elsewhere, open its project file (see [Export a figure](#export-a-figure)), or first open the original figure it was made from. Without either, the edited figure can only be viewed and exported.

### Edit

Choose a piece in the list or on the figure, then:

- **Remove** it.
- Change its hue, saturation and lightness. A tint colours white, grey and black pieces.
- Move it in front of or behind another piece.
- Set its motion: still, with the body, sway, dangle or flutter, with its softness and weight. The point it hangs from can be dragged on the figure.
- Rename it, when the figure lists its pieces.

Sleeves are part of the arm pictures. On a figure split into pieces they are found automatically and change colour with the garment.

### Split

Paint over something that was drawn into another layer, such as a brooch on a blouse. The layer is guessed from what you paint and can be changed. The result becomes a piece of its own or joins an existing piece.

Nothing is drawn under a piece that was split off. If you remove or move it, fill the gap by [redrawing](#redraw) the layer below.

### Add

Add a piece from another figure, with the bones it swings by, or from a PNG, JPEG or WebP picture. Pieces of a figure that was converted from a LivLiv character cannot be used on another figure. Set its name, its kind and what it is worn on. Then move, scale, rotate or mirror it, set its order, and give it a motion.

To place something on a raised hand, choose that hand under **Worn on** and drag the piece into place. This needs a figure whose raised arms are 3D models.

### Bones

The skeleton found on the figure is drawn over it. You can:

- Drag a joint to where it belongs, or add joints that were not found.
- Edit the bones that clothes and ornaments bend by, and the strands the hair swings by.
- Move the pivot points of the head, body, eyes and mouth.
- Adjust the joints of raised arms, and how each part of the head lies at a full turn.

Changes show at once.

### Redraw

There are three ways to replace the picture of a layer, for clothes and ornaments as well as hair:

- **Export…** and **Replace…**: save the layer as a PNG, change it in a drawing app and put it back. A picture of the whole figure is saved beside it for reference. All layers of a piece can be exported and replaced together.
- **Generate…**: describe the change, and an image service redraws the layer. Connect Google, OpenAI or OpenRouter in the settings with your own key. Your description, the layer and a picture of the figure are sent to that service, which charges you directly.
- **An AI program**: [connect one](#notes-and-ai-access) and ask for what you want, such as hair that fades into another colour, a pattern on a jacket, or a new hair clip. It writes a short program that draws the picture, which runs in the app’s [sandbox](#code-scenes) without network or files. The code is kept on this computer, so you can ask for changes later.

A redrawn layer replaces the layer as it was when you exported it. If you later split something off that layer, export and redraw it again.

### Look the figure over

Zoom in with the buttons above the figure, or with the wheel while holding ⌘; then drag to look at another part of it. While a tool such as the brush is in use, drag with the right button.

The bar under the figure turns the head and plays gestures, expressions, mouth shapes, light and wind. Expressions are of two kinds: **Moving** ones go on living for as long as they are held, with small moves of the head, eyes and mouth, and **Still** ones are held. **Symbols**, such as a note or a question mark, go beside the head over any expression. Those a figure was not drawn for are greyed out. **Change** under the expressions sets how the figure gets from one to the next: naturally, suddenly, slowly or after a pause, and, if you like, by way of another expression; pick one to see it again. **Moves** plays a small move once: a nod, a shake of the head, a glance, a wink, a lifted hand, a shrug, a sigh, a bounce or a startle. The arms of a figure that stands hang and only go with its body, so there **Lift hand slightly** is greyed out. **Fine-tune** sets one thing of the figure at a time, over whatever else is chosen: the eyes, brows, mouth, body, arms and hair, a tab each; the button beside a slider gives it back. Under them, **Idle** and **Blink** turn off what it does by itself, **Talk** has it speak, and **Follow pointer** has it look where the pointer is. **Shake** shows how loose parts swing, and **Play all** goes through everything. None of this is saved.

With a gesture held, drag the point on the hand to correct where it goes. This needs 3D arms.

**Check** shows how close the figure is to the format's limits, which pieces use the most texture space, and what may cause trouble later. It also shows how the figure on screen is playing: how many layers it has, how far it may move, and what each frame costs.

### Save and versions

**Preview** (⌘T) shows exactly what saving would produce. **Save** makes a new version, and older ones are kept. Unsaved changes are restored the next time the app opens.

**History**, beside the bar, lists every version with its changes. Return to any version, or compare two of them side by side with a list of the differences.

### Export a figure

- A **Charamove figure**: one `.chara` file, to keep or send, or a folder for apps and engines that use Charamove Player. An edited figure does not carry the original it was made from, so elsewhere it can only be viewed and exported. The figure's generation and the version of its format are shown.
- A **project file** (`.charaproj`), to go on editing on another computer: all versions, the original and unsaved changes. Open it like a figure. If the figure is there already, it gets the versions it lacks, and unsaved changes made there stay.
- A **game engine bundle**, as a folder or ZIP, with PNG sequences if wanted. The player's Godot extension (`player/engines/godot`) draws the figure live from it. There, 3D arms are raised flat, without turning in depth as they do in the app. A piece worn on a hand fades out with the arm as it is raised, and hand positions you adjusted do not apply. Light and tears are not drawn. Other engines can use the PNG sequences.
- A **picture**: one transparent PNG in the pose and light on screen.

## Animation

### Source

Add these under **Source**. Files are copied into the app, and the originals are not changed. A file can be up to 1 GB. A picture or a sound can also be dropped on the window: on the timeline it goes where it is let go, and on the row of the effects, the backing or the foreground it becomes that.

| Item | Notes |
| --- | --- |
| Figure | The film keeps the version it was made with. |
| Voice | Speech or singing without instruments. |
| Lines or lyrics | Typed, or from a text, LRC or SRT file. |
| Backing | Music. Its beats are detected. |
| Sound effects | Any other sounds, added at the playhead. As many as needed play at once, each with its own volume and fades. They do not change the film's length or the beat. |
| Backdrop | A picture, or a video (MP4, MOV, M4V, WebM, MKV) that repeats without sound. **Speed** makes a video slower or faster, or holds it still at 0; **Loop crossfade** blends its end into its beginning. **Lighting** lights the characters with its colours, from where it is bright. |

### First draft

**Generate draft** lays out head, body, expressions, gaze, hands, mouth, camera, captions and backdrops from the voice and its text. It is made by itself when you first add a voice; **Regenerate** makes another.

- Japanese is read with a dictionary, Chinese by pinyin, and English with a pronouncing dictionary. Wrong readings can be corrected beside the text.
- Without text, the mouth follows the sound alone and may miss sounds made with closed lips (m, b, p).
- For loud singing, **Mouth size** under **Picture** opens the mouth up to one and a half times as far, throughout the film. **Mouth offset** moves it all earlier or later.
- **Opening and ending** under **Picture** fades the whole film in from a colour and out to it, words included. Sound does not fade with it.
- With music, the draft follows the parts of the song: verse, quiet part and chorus each have their own backdrop in the characters' colours, a chorus mostly opens with a wide shot, and shots change faster in it. Without music there is one backdrop for all of it. **Regenerate** gives other backdrops. They are left out where you put a backdrop of your own, chose another background colour, removed all of them, or had a draft without them.
- With music, movement follows the beat: smaller in quiet passages, larger in loud ones. If the beat was detected wrongly, correct its position, speed or bar length. Music alone gives a draft with the mouth still.
- No AI model is used. Anything you changed by hand is kept when you generate again.

### Timeline

The timeline holds segments. Drag a segment to move it, drag its ends to change its length, or split or delete it. The panel on the right sets its amount, start, length, easing, and how it fades in and out. Moves, shots and scenes on the right are added at the playhead with a click, or dragged onto the timeline. Segments snap to the beats. A film can be up to 20 minutes long.

Two moves of the same part can go on at once: a tilt during a turn, a nod while looking aside, a blush with a smile. A move added over one that goes another way combines with it; change this under **With moves of the same part**, where **Replace** has the later one take over. A wink shuts one eye over whatever face there is, and a symbol goes beside the head over it. **Moving** expressions go on living for as long as their segment lasts. One brow can be raised by itself. The small moves of the body, **Lift hand slightly**, **Shrug**, **Sigh**, **Bounce** and **Startle**, are done once, or as often as you set, on top of whatever else goes on. A LivLiv character has more of these under **Body › LivLiv**: the moves of LivLiv's own player, such as leaning in, turning away or a bow. Those that go to a side have a **Direction**. A waving hand has a speed and an amount, where the character's arm has bones.

An expression fades in unless you choose another way under **Change**: **Natural**, **Sudden** with a small start, **Slow**, or **Paused**, where the figure is still for a moment first. **By way of** has it pass through another expression on the way.

For what no move does, **Curves** moves her control by control: pick the ones to move (of the head, body, arms, eyes, brows, mouth and hair; those that would move nothing of the figure are greyed out), and set each once or at moments of its own. Everything not picked goes on as the other moves say.

Segments can be cut, copied, pasted at the playhead and duplicated, one or several at once. Pasted moves go to the character you are working on; what they come over gives way. Right-click the timeline and choose **Select all after here** to move everything that follows together.

To change the time itself, drag across the ruler with Shift held, or choose **Select a time range** in the right-click menu. **Insert blank** puts in as much time as is selected, and **Delete range** takes that time out. Everything after it moves along: sounds, mouth, shots and scenes. A sound that was playing there is cut and goes on after it.

To move along a long film once the timeline is zoomed in, turn the wheel over the ruler, or anywhere on the timeline with Shift held; drag the bar below it; or drag with the right button. The playhead or a segment dragged to an edge takes the timeline along.

Amounts go up to 100. Two body movements, **Rise** (stretching up) and **Sink** (lowering), go further, to the limit of each figure.

### Pictures and videos

A picture or a video fills the frame behind the characters, or lies anywhere in it. Select it and choose **Free** under **Area**: drag it on the picture, drag a corner to resize it, and drag the handle above it to turn it. It snaps to the middle of the frame and to straight angles; hold Shift to place it freely. **Position** puts it behind the characters or in front of them. In front it stays where it is in the frame; behind them it moves with the shot. To add one in front directly, right-click the foreground or backdrop row.

Part of a backdrop can stand in front of the characters, such as a desk they sit at or a railing. Select the backdrop and choose **Outlined area** under **In front of characters**, then draw around it on the picture: click to add points, or drag to trace; click the first point or press Return to finish. Drag the points to adjust them. For shapes that are hard to outline, choose a black and white picture instead; the characters are hidden where it is white. **All of it** puts a transparent picture, such as a cut-out desk, in front of the characters while it still moves with the shot. In a video, outline something that does not move.

**Shadow on it** darkens the desk or railing right where a character goes behind it.

**Darken** makes a backdrop darker and leaves the characters as they are. A character has the same setting: select their bar on the timeline.

Its place, size, rotation, opacity and darkness can change over time, and so can the volume of a sound. Press the diamond next to a setting to add a keyframe at the playhead, move the playhead and change the setting again, or drag on the picture; the diamond next to **Placement** sets all four at once. Keyframes are marked on the segment as they are for code scenes, and move with it.

### Text

For a title, a sign or words behind a character, right-click the foreground, backdrop or caption row and choose **Add text**, or use the button in the caption panel. Text can be dragged, resized, turned, mirrored and changed over time like a picture, and written horizontally or vertically. A font that is not installed is replaced by a sans-serif one.

### Several characters

A film holds up to six characters. Each has a place, movement, mouth and, if wanted, a voice and text. Without a voice of their own, they follow the first character's.

Each character's bar on the timeline sets when they are on screen. They can appear at once, fade in, grow in place, or enter from an edge of the picture, and leave in the same ways. Each time on screen can have its own place.

Characters can also move while they are on screen. Select the bar and add keyframes for the size, position, rotation or opacity in the panel, as for pictures; with a keyframe set, dragging the character on the picture adds one at the playhead. A close shot follows them. **Mirror** shows a character as in a mirror, movements included.

### Camera

Shots show the whole figure, the figure from the waist or chest up, or the face. Scroll on the picture to move closer, drag to aim, and choose a slow movement or a transition. For a movement of your own, press the diamond next to **Framing**, move the playhead and frame the picture again; the lean has a diamond too. A shot that already has a slow movement is turned into keyframes that begin and end as it did. With several characters, a close shot shows only its own character where another would be cut off at the edge; change this under Others. The panel says when a shot is enlarged so far that it becomes blurry.

### Captions

Captions are made from the text with the draft. An LRC or SRT file supplies its own times, and a second language at the same time is shown below in smaller type. Font, weight, size, colour, outline, background, letter spacing and position apply to all captions; set **Style** to **Own** to change them for one caption. **Layout** gives each phrase of a line a place of its own: in rows, in steps, one large and the rest small, or on both sides of the character; written across or down, in front of or behind the character, and letter by letter as it is sung. Lines laid out so can be on screen together. Other captions whose times overlap are shown one above the other. **Translation** set to **Fixed** keeps the second language in one place while the lines move about. For songs, captions can also be shown as animated lettering, made with [JIZURA](https://github.com/852wa/JIZURA).

### Performance

Add a video of a face, up to ten minutes long. The movement of its head, eyes, brows and mouth becomes a segment that can be moved, trimmed, split and scaled. Movements placed by hand take priority over it. When the film has a voice, the mouth follows the voice unless you choose the mouth from the video.

The video is read on your computer with MediaPipe and is not kept. Body movement is not read, and there is no live camera input.

### Code scenes

A code scene is a JavaScript module that draws part of the picture, behind or in front of the characters, with canvas 2D or WebGL2. It can respond to the time, the beat, the loudness and pitch of the music, the lyrics, and where the characters are. A scene in front can also work on the picture itself: grade it, blur what is behind the characters, or join two shots in a transition. The **Lyrics** scenes show the words of the song in a style of their own, in place of the captions, and the **Camera moves** scenes move the camera lightly on top of the shots. Most of the backdrops also light the characters, from where the light in the picture comes from and in its colour; **Light on character** sets how much, and a light you put on a character yourself goes before it. Twenty-nine are included, and others can be written by hand or by an AI. The full interface is in [src/scenes/guide.md](../src/scenes/guide.md).

A number or a colour of a scene can change over time. Press the diamond next to it to set its value at the playhead, move the playhead and change the value again. The marks on the segment show where something is set: click one to go there, or drag it to another time. On a mark, **Easing** sets how the value goes on from there. Press the diamond on a mark to remove it.

Some scenes have a point or an area to place. While the scene is selected its points and areas are shown on the picture: drag them there, or press the target next to the setting and click the picture, or drag across it for an area. It stays on what you put it on when the camera moves; if the shot has depth or goes around, only a scene behind the characters stays on the backdrop exactly. **Follows** ties it to a character's face instead.

With several characters in the film, **Applies to** limits a scene in front to one of them: a colour change or an outline is then on that character alone, and whoever stands nearer stays in front of it.

To use a scene in other films, select it and choose **Save template** next to its settings: it is kept with its code and settings, but without pictures from the film. Templates appear above the ready-made scenes. From the menu on a template you can export it as a `.charascene` file to give to others, or remove it. **Open…** next to **Code scenes** adds a `.charascene` file, or a `.js` file with the code alone, and so does dropping a `.charascene` file on the window.

Scenes run in a sandbox without access to the network, files, keys or the rest of the app. One that does not finish in time is stopped, and a film with a scene that fails is not exported.

### Export a video

Export an MP4 (H.264 and AAC) in landscape, portrait or square, from 720p to 4K. Set a start and an end to export only a part; a time range selected on the timeline is filled in. **Sound** writes only what is heard, as a WAV. Frames are computed one by one, so the export matches the preview. Encoding is done by the system, and an older system may not be able to encode video or sound.

A **project file** (`.charaproj`) holds the film itself with its figures, sounds, pictures and videos, to go on editing on another computer. Choose it when exporting, or **Save project file…** from the menu on a film; open it with **Open…**. Other films, actions and dialogue are saved the same way. `.charafilm` files from earlier versions, which have no figures in them, can still be opened.

## Game assets

### Actions

**Actions** offers thirty presets: idle and talking loops, mouth shapes, expressions and gaze directions. A preset becomes your own once you change it. Loops are seamless. An action can be up to 60 seconds long.

Export an action as:

- **Frames**: a folder of transparent PNGs and an `index.json`, described in `player/docs/engine-export.md`.
- **Sprite sheet**: one PNG for each action, at most 4096 pixels a side, with a JSON file that uses Aseprite's fields and `sprite-frames.tres` for Godot's AnimatedSprite2D. Several actions can be exported together at the same size and position. Frames that do not fit are made smaller.

Frame names repeat between sheets, so play them through the sheet's `animations`.

### Dialogue

**Dialogue** turns a folder of voice files into lines, one for each file. The text comes from a `.txt` file of the same name, from a table pasted out of a spreadsheet, or from typing. Each line gets its own draft. A new recording with the same file name replaces the old one and keeps the changes you made by hand. All lines together can be up to 20 minutes long.

The export contains:

- `lines.json`: the name, sound, text and length of each line.
- `cues/<line>.json`: mouth shapes over time, in Rhubarb Lip Sync's JSON format (`A` to `F` and `X`), with the app's own shape and opening beside them.
- The pictures, in one of three forms: eight pictures, one for each mouth shape; a sprite sheet for each line; or the frames of each line.

## Notes and AI access

An AI program that supports [MCP](https://modelcontextprotocol.io), such as Claude, Codex or Cursor, can work in the app with you. In **Animation**, choose **AI access** in the top bar, copy the instructions and paste them to your AI, or add the connection by hand. The top bar shows when a program is connected, and you can disconnect it there.

With **Notes** (N), mark a place on the picture and write what should change. Then tell your AI “handle my notes”, and it works through them.

The AI can do most of what you can: read and change the open figure or film, draw over a figure’s layers and draw new pieces with code, look at frames, check for problems such as stiff movement or a mouth out of step with the voice, write code scenes, export, and undo its own steps. It works on the same draft that you see, and does not overwrite changes you made since it last looked. It can also save a new version on this computer and write files without asking. Those are not undone, but older versions are always kept.

It must ask you before it deletes a figure, saves to a connected site, changes the version that site shows, or uses a paid image service. It cannot change settings. Films cannot be deleted in the app yet, by you or by an AI.

## Characters from other platforms

| | LivLiv (`.livliv`) | Catchlight (`.clm`) |
| --- | --- | --- |
| In films | Yes, drawn by LivLiv's player, with its own moves, without gestures or light | Yes, drawn by Catchlight's player, with the movements the file provides |
| In actions and dialogue | After conversion | No |
| Editing | After conversion | No |

**Open › Convert character from another platform…** turns a LivLiv character into a figure. Head turns, blinks, mouth shapes and the laughing, angry, sad and shy faces keep the original drawings. Other expressions are approximate or missing, clothes share one layer with the skin, and nothing swings by itself, hair included. The app lists what is missing after converting.

The character's author, licence and watermark stay with the converted figure. The watermark is drawn on films, pictures and frames. If the app cannot draw a watermark, it tells you, and you must add it yourself before publishing. The terms are shown under **Source** and when you export the figure.
