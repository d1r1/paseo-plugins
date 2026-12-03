# Draft: which chat tool an agent should use

Draft only. No rules file or skill refers to it yet. Each tool's own description tells an agent when to call it;
these lines are for a project's rules file, if the user adopts them.

- **A decision the user must make, or grilling:** call `ask_question_card`, one question per turn, then end the turn.
- **A short sound the user should hear:** call `show_audio` with a file from the working directory.
- **Everything else, or the tool is not in your tool list:** plain Markdown. For a decision, write the question, numbered
  options, your recommendation and its reason. Never mention a missing tool or try to install it.
- **The same interaction keeps coming back and Markdown serves it badly:** propose one focused plugin, as its own folder
  in `d1r1/paseo-plugins`. Build it when the user agrees. Do not stretch an existing card or write a general UI tool.
- **Installing is a separate decision.** The user approves it, at a named commit. An agent never installs a plugin itself.
