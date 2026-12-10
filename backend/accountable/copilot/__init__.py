"""The Copilot (R57-R66): questions about the CRM answered by a model that works through tools.

- api/copilot.py: the three routes, and the pieces each app holds (`setup`).
- conversation.py: the loop for one question, as a stream of events.
- prompt.py: the model's instructions.
- tools.py: the read tools; changes.py: the change tools, their cards and confirming them.
- evidence.py: "Based on", from the records the tools returned.
- inprocess.py: how every tool reaches the app's own API, as the signed-in person.
- openrouter.py, problems.py, status.py: talking to OpenRouter, its errors, and the key's state.
- formats.py: money and dates as the app writes them (R40), for the model and the cards.
- standin.py: the stand-in for OpenRouter, in test mode only.
"""
