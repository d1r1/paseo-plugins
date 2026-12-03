# Inline play

A Paseo plugin (0.18.0 or later). An agent calls `show_audio` with a file from its working directory, and a Play
button appears in the chat after the reply. Nothing plays by itself.

Only PCM WAV and MP3 files are read, up to 5 MB and 120 seconds, and only inside the working directory of the agent
that showed them. Symlinks and paths that leave the directory are refused. Every press of Play checks the file again.

## Install

Pinned to a commit of this repository; the daemon needs `pluginsEnabled` and `daemon.mcp.injectIntoAgents`.

```bash
paseo plugin install git:d1r1/paseo-plugins:inline-play --ref <commit>
paseo plugin remove inline-play
```

The tool reaches agents opened after the install.
