using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  sockets = [(name = "worker", http = (), service = "socratica")],
  services = [(name = "native-tutor", external = (http = ())), (name = "socratica", worker = (
    compatibilityDate = "2024-12-30",
    modules = [(name = "index.js", esModule = embed "index.js")],
    durableObjectNamespaces = [(className = "AgentDurableObject", uniqueKey = "socratica-desktop-tutor-v1")],
    durableObjectStorage = (inMemory = void),
    bindings = [
      (name = "AGENT_DURABLE_OBJECT", durableObjectNamespace = "AgentDurableObject"),
      (name = "DESKTOP_TUTOR", service = "native-tutor"),
      (name = "DESKTOP_TUTOR_TOKEN", fromEnvironment = "DESKTOP_TUTOR_TOKEN"),
      (name = "DESKTOP_WORKER_TOKEN", fromEnvironment = "DESKTOP_WORKER_TOKEN"),
      (name = "OPENAI_API_KEY", fromEnvironment = "OPENAI_API_KEY"),
      (name = "ANTHROPIC_API_KEY", fromEnvironment = "ANTHROPIC_API_KEY"),
      (name = "GOOGLE_API_KEY", fromEnvironment = "GOOGLE_API_KEY"),
      (name = "SARVAM_API_KEY", fromEnvironment = "SARVAM_API_KEY"),
      (name = "SARVAM_STT_MODEL", fromEnvironment = "SARVAM_STT_MODEL"),
      (name = "SARVAM_TTS_MODEL", fromEnvironment = "SARVAM_TTS_MODEL"),
      (name = "SARVAM_TTS_SPEAKER", fromEnvironment = "SARVAM_TTS_SPEAKER"),
      (name = "VOICE_STT_PROVIDER", fromEnvironment = "VOICE_STT_PROVIDER"),
      (name = "VOICE_TTS_PROVIDER", fromEnvironment = "VOICE_TTS_PROVIDER"),
      (name = "GNANI_API_KEY", fromEnvironment = "GNANI_API_KEY"),
      (name = "GNANI_STT_MODEL", fromEnvironment = "GNANI_STT_MODEL"),
      (name = "GNANI_TTS_VOICE", fromEnvironment = "GNANI_TTS_VOICE"),
    ],
  ))],
);
