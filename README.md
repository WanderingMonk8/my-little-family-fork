# My Little Family

English translation fork of [show1485-hub/My-lolvey-pet](https://github.com/show1485-hub/My-lolvey-pet). Lumiverse Spindle extension for raising one shared real-world pet in each chat.

## Features
- One independent pet per chat
- Dog, cat, rabbit, guinea pig, hamster, bird, and other
- Profile, age, care actions, separate user/character bonds
- Per-chat diary and memories
- Persistent state through Lumiverse chat variables
- Welfare-first: offline time alone never reduces health or needs
- Optional floating pet widget: a draggable avatar of the active pet
  - Hover over it (or double-tap on mobile) to see its main stats
  - Right-click (or long-press on mobile) for care actions
  - Enable it with the **Floating Pet Widget** checkbox in the Pet tab (requires the `ui_panels` permission)

## Install
Install this public repository from Lumiverse's Spindle extensions panel:
https://github.com/WanderingMonk8/my-little-family-fork

Enable the extension, open a character chat, and use the **Pet** drawer tab.
Add `{{@companion_pet}}` to the character prompt to provide the latest pet summary.

## Data
The extension stores state in the chat-scoped variable `mlc_pet_state` and prompt summary in `companion_pet`. It does not read chat message history. Diary entries are created only from explicit UI actions or user-entered notes.

## Status
MVP 0.1.0. Syntax and archive checks passed; installation and runtime behavior still require verification in the target Lumiverse environment.

## Credits & License
- Original project and author: [show1485-hub/My-lolvey-pet](https://github.com/show1485-hub/My-lolvey-pet) by 희님 (Heenim).
- This repository is an English translation fork. The upstream repository does not include a license file, so all rights to the original work remain with its author. This fork preserves attribution to the original author.
