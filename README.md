# My Little Companion

Lumiverse Spindle extension for raising one shared real-world pet in each chat.

## Features
- One independent pet per chat
- Dog, cat, rabbit, guinea pig, hamster, bird, and other
- Profile, age, care actions, separate user/character bonds
- Per-chat diary and memories
- Persistent state through Lumiverse chat variables
- Welfare-first: offline time alone never reduces health or needs

## Install
Install this public repository from Lumiverse's Spindle extensions panel:
https://github.com/show1485-hub/My-lolvey-pet

Enable the extension, open a character chat, and use the **펫** drawer tab.
Add `{{@companion_pet}}` to the character prompt to provide the latest pet summary.

## Data
The extension stores state in the chat-scoped variable `mlc_pet_state` and prompt summary in `companion_pet`. It does not read chat message history. Diary entries are created only from explicit UI actions or user-entered notes.

## Status
MVP 0.1.0. Syntax and archive checks passed; installation and runtime behavior still require verification in the target Lumiverse environment.