# Redaktionshelfer – texts and pictures for TYPO3 editors

A button in the rich text editor (CKEditor). Editors write a prompt or take an e-mail, and get a
draft text. **The AI model (Gemma 4 E2B) runs in the browser of the editor**: no cloud service, no
API key, no costs per text. The model files come from your own TYPO3 server.

*Hergestellt im Sauerland · EMBERGSOFT*

## What it does

1. **Prompt** or **e-mail** (IMAP, read only, mails stay unread, only allowed senders).
2. The model first lists the facts. The editor checks them, then the text is written from this list only.
   Numbers are compared with the facts afterwards (plain code, no AI).
   With an e-mail, the beginning of the subject (`Blog: …`, `News: …`) picks the type of text.
3. The editor reads the text and inserts it. Nothing is published automatically.
4. Optional picture, saved in the file list with an alternative text and inserted together with the text:
   attached to the file field of the record, or as an own image element after a plain text element.
   Both are written only when the editor saves.
   - **Infographic** (recommended): drawn from the checked facts, three templates. Numbers that are
     not in the facts are refused.
   - **Photo from the e-mail**: location and camera data are removed.
   - **AI picture** (diffusion model, off by default): can be badly wrong, editors see a warning.

Current limits: texts are tuned for **German**. The model is small and misunderstands sentences now
and then. Always check the facts.

## Requirements

- TYPO3 14.3+, PHP 8.2+, backend with HTTPS
- 3.6 GB space on the server (5.5 GB during the installation), 0.9 GB more for AI pictures
- Editors: current browser with WebGPU and a graphics card with about 3 GB free memory. Every browser
  loads 3.6 GB once. Without a suitable graphics card the CPU is used and the editor is told so, but
  this is extremely slow. Chrome on Linux has to be
  switched on once, see below.

### Chrome on Linux: switch on the graphics card

On Windows and macOS, WebGPU normally works at once. On Linux, every editor does this once:

1. Open `chrome://flags/#enable-unsafe-webgpu` and choose **Enabled**.
2. Open `chrome://flags/#enable-vulkan` and choose **Enabled**.
3. Save your work and restart Chrome with **Relaunch**.

The window then shows "Graphics card is used". Chrome calls this feature experimental on Linux and it
applies to all websites; if pictures are displayed wrongly, set both back to **Default**.

## Installation

```
composer require embergsoft/redaktionshelfer
vendor/bin/typo3 extension:setup
vendor/bin/typo3 redaktionshelfer:model:install
vendor/bin/typo3 redaktionshelfer:model:install picture    # only for AI pictures
```

Without internet access on the server: `--source=/folder/with/original/files`.

Settings: *Settings > Extension Configuration > redaktionshelfer*. The mail password can be set with
the environment variable `REDAKTIONSHELFER_IMAP_PASSWORD` instead. Use an own mailbox for this: the
sender address of a mail can be forged, and everybody with the permission reads these mails.

Permissions (backend user groups, custom options): **use the button**, **read e-mails**. Admins may
do both.

### Own types of text (page TSconfig)

```
tx_redaktionshelfer.types.wohnung {
    label = Wohnung
    keywords = wohnung, unterkunft
    prompt = Schreibe eine Beschreibung der Unterkunft mit 100 bis 160 Wörtern. …
}
```

## Switch off, remove

- Switch off: setting *Active* – the button disappears at once, nothing else changes.
- Remove: `vendor/bin/typo3 redaktionshelfer:model:remove`, then `composer remove embergsoft/redaktionshelfer`.
  The extension has no database tables. Texts and saved pictures stay. TYPO3 keeps the settings of
  removed extensions in `config/system/settings.php`: delete the block `redaktionshelfer` there if it
  contains the mail password.
- Without Composer: the Extension Manager installs, deactivates and removes the extension; the
  commands are called with `typo3/sysext/core/bin/typo3`.

Models are stored in `var/redaktionshelfer` (not public). If your deployment replaces `var`, set a
fixed folder in the settings.

## Licences

Extension: GPL-2.0-or-later. Included: Transformers.js (Apache-2.0), ONNX Runtime Web (MIT), Lucide
icons (ISC). Downloaded by the command, not included: Gemma 4 E2B (Apache-2.0), SDXS-512-DreamShaper
(CreativeML Open RAIL++-M, with use restrictions: you have to accept them if you use AI pictures).
