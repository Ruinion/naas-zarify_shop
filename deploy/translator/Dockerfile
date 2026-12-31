# Self-hosted machine translation for the catalog: LibreTranslate with the
# shop's five languages baked in.
#
#   docker build -t zarify-translator deploy/translator
#
# The API reaches it at LIBRETRANSLATE_URL (TRANSLATE_PROVIDER=libretranslate);
# it is never published to the internet, so it runs without API keys.
# Pinned by digest: the models below are installed against this exact release.
FROM libretranslate/libretranslate:v1.9.6@sha256:1de2d7056bb8ad607a412f4563d9abe324ff632b43b5be9428bcc8e213aebb32

# Russian is the catalog's source. The Argos index has no direct ru→tr, ru→fa
# or ru→es pair, so LibreTranslate goes through English; this installs ru↔en,
# en↔tr, en↔fa and en↔es plus their MiniSBD sentence splitters into the image
# user's home. At runtime nothing is downloaded: LibreTranslate only fetches
# models when fewer than two packages are installed or an update is forced.
ARG MODELS=ru,en,tr,fa,es
RUN ./venv/bin/python scripts/install_models.py --load_only_lang_codes "$MODELS"

# LT_THREADS is the number of gunicorn workers, and each worker loads its own
# copy of the models: one keeps the memory at a single set on the shop's
# 4 GB server. The admin translates a field or a page at a time; one is plenty.
# ARGOS_INTRA_THREADS: CTranslate2's threads per translation. Its default
# (0) sizes them to the host, which inside compose's one-CPU quota throttles
# a pivot translation (ru→en→fa) into minutes; one matches the quota.
ENV LT_LOAD_ONLY=$MODELS \
    LT_UPDATE_MODELS=false \
    LT_THREADS=1 \
    ARGOS_INTRA_THREADS=1 \
    LT_HOST=0.0.0.0 \
    LT_PORT=5000 \
    LT_DISABLE_WEB_UI=true \
    LT_DISABLE_FILES_TRANSLATION=true

HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=5 \
  CMD ["./venv/bin/python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=4)"]
