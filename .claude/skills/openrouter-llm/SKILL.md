---
name: openrouter-llm
description: Use this to write code that calls an LLM using LiteLLM and OpenRouter with this project's free model, including Structured Outputs.
---

# Calling an LLM via OpenRouter (free model)

These instructions allow you to write code to call an LLM through OpenRouter using LiteLLM.
The project uses free OpenRouter models, so no credits or card are needed.

## Setup

The OPENROUTER_API_KEY must be set in the .env file and loaded in as an environment variable.

The uv project must include litellm and pydantic: `uv add litellm pydantic`

## Code snippets

Use code like these examples to call the LLM.

### Imports and constants

```python
from litellm import completion

MODEL = "openrouter/meta/muse-ember-1.1:free"
FALLBACK_MODELS = ["openrouter/nvidia/nemotron-3.5-super-vl:free"]
```

### Code to call for a text response

```python
response = completion(model=MODEL, messages=messages, reasoning_effort="low", fallbacks=FALLBACK_MODELS)
result = response.choices[0].message.content
```

### Code to call for a Structured Outputs response

```python
response = completion(model=MODEL, messages=messages, response_format=MyBaseModelSubclass, reasoning_effort="low", fallbacks=FALLBACK_MODELS)
result = response.choices[0].message.content
result_as_object = MyBaseModelSubclass.model_validate_json(result)
```

## Notes

- Free models are rate limited (about 50 requests a day without credits) and can return 429 Too Many Requests when busy. `fallbacks` retries on the second model; still catch errors and show the user a friendly "try again" message.
- Free providers may log prompts. Use made-up data when testing.
- Only these two free models support Structured Outputs reliably for this project; check OpenRouter's model list before switching to another.
