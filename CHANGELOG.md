# 0.1.5
- Maintenance release, no changes in the code.

# 0.1.4
- Text and picture are inserted together. If the record has a field for files (e.g. text with image, news), the picture is attached there. Otherwise an own image element is created after the text. Both only when the editor saves.
- New text is no longer merged with the text that stands next to the cursor.

# 0.1.3
- A prompt now works like an e-mail: the model lists the facts first, the editor checks them, then the text is written from this list.
- Number check without AI: the window shows numbers of the text that are not in the facts, and numbers of the facts that are missing in the text.
- The topic / heading of the picture is filled from the heading of the text.
- Hint when the graphics card has too little free memory.
- Stricter instructions: no praise, no invented target groups, all facts have to appear.

# 0.1.2
Without a usable graphics card the window now says what to do (Chrome on Linux: the two switches; other browsers; HTTPS).

# 0.1.1
Composer package is now `embergsoft/redaktionshelfer`, PHP namespace `Embergsoft\Redaktionshelfer`. No other changes.

# 0.1.0
First version: editor button, prompt, e-mail, infographic, photo from the e-mail, AI picture (option).
