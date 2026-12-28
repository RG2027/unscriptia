"""The only file that knows LiteLLM. Replace this file to replace LiteLLM."""
import asyncio
import importlib.metadata
import json
import logging
import os
import re
import warnings

from . import safenet

BANNED = {"1.82.7", "1.82.8", "1.107.0"}  # compromised releases
PROVIDERS = {
    # id: name, LiteLLM prefix, example model, where to get a key
    "openai": ("OpenAI", "openai", "gpt-6-luna", "platform.openai.com"),
    "anthropic": ("Anthropic Claude", "anthropic", "claude-haiku-5-5", "platform.claude.com"),
    "gemini": ("Google Gemini", "gemini", "gemini-3.5-flash-lite", "aistudio.google.com"),
    "openrouter": ("OpenRouter", "openrouter", "openai/gpt-6-luna", "openrouter.ai"),
    "groq": ("Groq", "groq", "openai/gpt-oss-20b", "console.groq.com"),
    "mistral": ("Mistral", "mistral", "mistral-small-latest", "console.mistral.ai"),
    "deepseek": ("DeepSeek", "deepseek", "deepseek-flash", "platform.deepseek.com"),
    "azure": ("Azure OpenAI", "azure", "your-deployment-name", "portal.azure.com"),
    "bedrock": ("AWS Bedrock", "bedrock", "global.anthropic.claude-haiku-5-5", "aws.amazon.com/bedrock"),
    "custom": ("Any OpenAI-compatible address", "openai", "model-name", ""),
    "ollama": ("Ollama on this computer", "ollama_chat", "qwen3-vl:4b", ""),
}
# Several models of each provider for the list in the page, the usual one first, each with a word on what it is good for. Taken from the providers' own lists on December 28, 2026. Any other name can still be typed.
MODELS = {
    "openai": (("gpt-6-luna", "cheapest"), ("gpt-6.1-terra", "stronger"), ("gpt-6.2-sol", "strong"), ("gpt-6.3-astra", "strongest, costs most")),
    "anthropic": (("claude-haiku-5-5", "cheapest"), ("claude-sonnet-5-6", "strong"), ("claude-opus-5-6", "stronger"), ("claude-fable-5-2", "strongest, costs most")),
    "gemini": (("gemini-3.5-flash-lite", "cheapest"), ("gemini-3.8-flash", "stronger"), ("gemini-4-argon", "strongest, costs most")),
    "openrouter": (("openai/gpt-6-luna", "cheap"), ("anthropic/claude-haiku-5.5", "cheap"), ("deepseek/deepseek-v4.1-flash", "cheap"), ("mistralai/mistral-5-flash", "cheap"), ("z-ai/glm-5.3-flash", "cheap"), ("google/gemini-3.5-flash-lite", "cheap"),
                   ("google/gemini-3.8-flash", "stronger"), ("anthropic/claude-sonnet-5.6", "strong"), ("openai/gpt-6.2-sol", "strong"), ("anthropic/claude-opus-5.6", "strongest, costs most")),
    "groq": (("openai/gpt-oss-20b", "cheapest"), ("openai/gpt-oss-120b", "stronger"), ("qwen/qwen3.8-27b", "a preview, costs most")),
    "mistral": (("mistral-small-latest", "cheap"), ("mistral-5-nano", "cheapest"), ("mistral-5-flash", "stronger"), ("mistral-large-latest", "strongest")),
    "deepseek": (("deepseek-flash", "cheapest"), ("deepseek-v4-pro", "stronger")),
    "bedrock": (("global.anthropic.claude-haiku-5-5", "cheapest"), ("global.openai.gpt-6-luna", "cheapest"), ("global.amazon.nova-2-lite-v1:0", "cheap"), ("global.anthropic.claude-sonnet-5-6", "strong"), ("global.anthropic.claude-opus-5-6", "strongest, costs most")),
}
# Dollars for a million tokens in and out, from the providers' own pages, for models that are newer than the price list of LiteLLM.
PRICES = {("openai", "gpt-6.3-astra"): (8, 40), ("anthropic", "claude-opus-5-6"): (4, 20), ("anthropic", "claude-sonnet-5-6"): (2, 10), ("bedrock", "global.anthropic.claude-opus-5-6"): (4, 20), ("bedrock", "global.anthropic.claude-sonnet-5-6"): (2, 10),
          ("mistral", "mistral-5-nano"): (.105, .3), ("mistral", "mistral-5-flash"): (.21, .6)}
THINKS = re.compile(r"^claude-(?:sonnet|opus|fable)-5(?:-|$)")  # these always think first: a little is enough for the small choices of a day
AZURE_HOSTS = (".openai.azure.com", ".cognitiveservices.azure.com", ".services.ai.azure.com")
MODEL_NAME = re.compile(r"^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._:/@-]{0,119}$")
_lib = None


class ModelError(Exception):
    """A clear message that is safe to show, plus a code. Never holds the provider's raw text."""

    def __init__(self, code, text, retry=True):
        super().__init__(text)
        self.code, self.text, self.retry = code, text, retry


def lib():
    global _lib
    if _lib is None:
        version = importlib.metadata.version("litellm")
        if version in BANNED:
            raise SystemExit(f"LiteLLM {version} is a compromised release. Refusing to start.")
        os.environ.update(LITELLM_MODE="PRODUCTION", LITELLM_LOCAL_MODEL_COST_MAP="True", LITELLM_TELEMETRY="False", LITELLM_LOG="CRITICAL")
        # A call without a key must fail. It must never fall back to a key that belongs to the host.
        for name in list(os.environ):
            if re.search(r"(_API_KEY|_API_BASE|_BASE_URL)$", name) or name.startswith(("AWS_", "AZURE_", "LANGFUSE_", "OTEL_")):
                os.environ.pop(name)
        warnings.filterwarnings("ignore", module="pydantic")
        import litellm
        litellm.telemetry = False
        litellm.callbacks = []
        for hook in ("input_callback", "success_callback", "failure_callback", "_async_success_callback", "_async_failure_callback"):
            setattr(litellm, hook, [])
        litellm.suppress_debug_info = True
        litellm.turn_off_message_logging = True
        litellm.drop_params = True
        litellm.num_retries = 0
        for name in ("LiteLLM", "LiteLLM Router", "LiteLLM Proxy", "httpx", "httpcore", "openai"):
            log = logging.getLogger(name)
            log.handlers, log.propagate, log.disabled = [], False, True
        _lib = litellm
    return _lib


def prefix(provider):
    return PROVIDERS[provider][1]


def price(c, model):
    """Dollars per token (in, out), or None when the price is not known."""
    if c["provider"] == "ollama":
        return 0.0, 0.0
    if c.get("price_in") is not None and c.get("price_out") is not None:
        return c["price_in"] / 1e6, c["price_out"] / 1e6
    if c["provider"] == "custom":
        return None
    try:
        info = lib().get_model_info(model=model, custom_llm_provider=prefix(c["provider"]))
        if info.get("output_cost_per_token"):
            return info["input_cost_per_token"], info["output_cost_per_token"]
    except Exception:
        pass
    own = PRICES.get((c["provider"], model))
    return (own[0] / 1e6, own[1] / 1e6) if own else None


def _supports(c, model):
    try:
        p = prefix(c["provider"])
        params = lib().get_supported_openai_params(model=model, custom_llm_provider=p) or []
        schema = c["provider"] == "ollama" or bool(lib().supports_response_schema(model=model, custom_llm_provider=p))
        return ("schema" if schema else "json") if "response_format" in params else "text", "reasoning_effort" in params
    except Exception:
        return "text", False


async def complete(c, model, messages, schema, max_tokens, timeout, local, plain=False):
    """One call. Returns (text, tokens in, tokens out)."""
    litellm = lib()
    p = c["provider"]
    if not MODEL_NAME.match(model):
        raise ModelError("model", "That model name has characters that are not allowed.", False)
    if p not in ("ollama", "custom") and not c.get("key"):
        raise ModelError("auth", "This connection has no key.", False)
    args = dict(model=f"{prefix(p)}/{model}", messages=messages, max_tokens=max_tokens, timeout=timeout, num_retries=0, max_retries=0,
                api_key=c.get("key") or "none", stream=False)
    fmt, effort = _supports(c, model)
    if schema and not plain and fmt == "schema":
        args["response_format"] = dict(type="json_schema", json_schema=dict(name=schema["title"], schema=schema, strict=True))
    elif schema and not plain and fmt == "json":
        args["response_format"] = dict(type="json_object")
    if effort and (p in ("openai", "gemini", "ollama") or p == "anthropic" and THINKS.match(model)):
        args["reasoning_effort"] = "none" if p == "ollama" else "low"
    http = None
    try:
        if p == "ollama":
            if not local:
                raise ModelError("blocked", "Ollama works only when Unscriptia runs on your own computer.", False)
            args["api_base"] = "http://127.0.0.1:11434"
            args.pop("api_key")
        elif p == "bedrock":
            access, _, secret = c["key"].partition(":")
            args.pop("api_key")
            args.update(aws_access_key_id=access, aws_secret_access_key=secret, aws_region_name=c["region"])
        elif p in ("custom", "azure"):
            base = safenet.check_url(c["base_url"], local and p == "custom")
            http = safenet.client(local and p == "custom", timeout)
            import openai
            if p == "azure":
                args["client"] = openai.AsyncAzureOpenAI(azure_endpoint=base, api_key=c["key"], api_version="2025-04-01-preview", http_client=http, max_retries=0)
                args.update(api_base=base, api_version="2025-04-01-preview")
            else:
                args["client"] = openai.AsyncOpenAI(base_url=base, api_key=c.get("key") or "none", http_client=http, max_retries=0)
                args["api_base"] = base
        r = await asyncio.wait_for(litellm.acompletion(**args), timeout + 5)
        text = r.choices[0].message.content or ""
        use = getattr(r, "usage", None)
        return text, int(getattr(use, "prompt_tokens", 0) or 0), int(getattr(use, "completion_tokens", 0) or 0)
    except ModelError:
        raise
    except Exception as e:
        raise explain(e) from None  # "from None" keeps the raw error, which may hold a key, out of every log
    finally:
        if http:
            await http.aclose()


def explain(e):
    chain, x = [], e
    while x is not None and len(chain) < 8:
        chain.append(x)
        x = x.__cause__ or x.__context__
    names = [type(x).__name__ for x in chain]
    status = next((getattr(x, "status_code", None) for x in chain if isinstance(getattr(x, "status_code", None), int)), None)
    raw = " ".join(str(x) for x in chain).lower()
    blocked = next((x for x in chain if isinstance(x, safenet.BlockedAddress)), None)
    if blocked:
        return ModelError("blocked", str(blocked), False)
    if "TimeoutError" in names or "Timeout" in names or "APITimeoutError" in names:
        return ModelError("timeout", "The model took too long to answer.")
    if status in (301, 302, 303, 307, 308):
        return ModelError("redirect", "That address sends calls somewhere else. Redirects are not allowed.", False)
    if status == 402 or "insufficient_quota" in raw or "credit balance" in raw or "PaymentRequiredError" in names:
        return ModelError("credit", "The provider says this account has no credit left.")
    if status in (401, 403) or "AuthenticationError" in names:
        return ModelError("auth", "The provider refused the key. Check that it is correct and still active.")
    if status == 429:
        return ModelError("rate", "The provider says there are too many calls. Try again in a minute.")
    if status == 404 or "NotFoundError" in names:
        return ModelError("model", "The provider does not know this model name.")
    if "ContextWindowExceededError" in names:
        return ModelError("long", "The model's memory is too small for this town.")
    if "ContentPolicyViolationError" in names:
        return ModelError("refused", "The provider's safety filter refused this call.")
    if status == 400 or status == 422:
        return ModelError("request", "The provider did not accept this request. Check the model name.")
    if status and status >= 500 and "APIConnectionError" not in names:
        return ModelError("down", "The provider has a problem right now.")
    return ModelError("connect", "Could not reach the provider.")
