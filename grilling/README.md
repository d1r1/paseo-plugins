# Grilling

A Paseo plugin (0.18.2 or later). An agent asks one question as a card in its chat, and gets one structured answer back.

1. Ask an agent to question a plan step by step. It calls `ask_question_card` and ends its turn.
2. The card appears after the reply: the question, 2 to 5 options, the agent's recommendation and why.
3. Pick an option and a confidence (low, medium, high), write your reasoning if you want to, press **Send answer**.
4. The agent receives one message with all of it. The card becomes a read-only record.

An answer is sent once. If the agent is busy, it waits for the current turn to end. A newer question closes the
older card. A card you ignore does nothing; you can always answer in the message box instead.

**Dictation.** Paseo's Cmd+D writes only to the message box, and a second Cmd+D sends the text. Press Cmd+D, speak,
press **Insert**, then **Move text from the message box here** on the card.

## Install

Pinned to a commit of this repository; the daemon needs `pluginsEnabled` and `daemon.mcp.injectIntoAgents`.

```bash
paseo plugin install git:d1r1/paseo-plugins:grilling --ref <commit>
paseo plugin remove grilling
```

The tool reaches agents opened after the install.
