# Changelog

Notable changes to `inline-play`. The other plugins in this repository version separately. This plugin is not
published to npm; it is installed from a commit of this repository.

## [0.1.0] — 2026-12-03

### Added

- **A Play button in the chat.** An agent calls `show_audio` with a WAV or MP3 from its working directory, up to
  5 MB and 120 seconds, and the button appears after its reply. Nothing plays by itself.
