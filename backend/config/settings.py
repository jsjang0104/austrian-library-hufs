from pathlib import Path
from decouple import config, Csv
from django.core.exceptions import ImproperlyConfigured
import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent
# Fail closed unless local development is explicitly enabled.
DEBUG = config("DEBUG", default=False, cast=bool)
SECRET_KEY = config("SECRET_KEY")
if not DEBUG and (
    len(SECRET_KEY) < 50
    or len(set(SECRET_KEY)) < 5
    or SECRET_KEY.startswith("django-insecure-")
):
    raise ImproperlyConfigured("SECRET_KEY must be a strong, unique production secret.")

ALLOWED_HOSTS = config(
    "ALLOWED_HOSTS",
    default="ohjigo-library.onrender.com,ohjigo-library-library.onrender.com",
    cast=Csv(),
)
render_host = config("RENDER_EXTERNAL_HOSTNAME", default="")
if render_host:
    ALLOWED_HOSTS.append(render_host)
if DEBUG:
    ALLOWED_HOSTS += ["localhost", "127.0.0.1", "[::1]"]

# Existing Render services still invoke collectstatic during the build.
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
INSTALLED_APPS = ["django.contrib.staticfiles", "rest_framework", "corsheaders", "common", "library"]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "common.middleware.SearchEngineIndexingMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# Preview domains must be individually opted in; never trust all vercel.app sites.
CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS",
    default="https://austrian-library-hufs.vercel.app",
    cast=Csv(),
)
if DEBUG:
    CORS_ALLOWED_ORIGINS += ["http://localhost:5173", "http://127.0.0.1:5173"]
CORS_URLS_REGEX = r"^/api/(?:books|notices)/.*$"
CORS_ALLOW_METHODS = ("GET", "HEAD", "OPTIONS")
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
db_url = config("DATABASE_URL", default=None)

if db_url:
    DATABASES = {
        "default": dj_database_url.config(
            default=db_url, conn_max_age=0, ssl_require=True
        )
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_THROTTLE_RATES": {"smart_search": "30/min"},
}

# 운영(HTTPS) 환경 보안 헤더. Render 가 TLS 를 종료하고 X-Forwarded-Proto 를 넘긴다.
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_REFERRER_POLICY = "same-origin"
    X_FRAME_OPTIONS = "DENY"

LANGUAGE_CODE = "ko-kr"
TIME_ZONE = "Asia/Seoul"
USE_I18N = True
USE_TZ = True

MEDIA_ROOT = BASE_DIR / "media"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

HF_API_TOKEN = config("HF_API_TOKEN", default="")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {"class": "logging.StreamHandler"},
    },
    "loggers": {
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
        "library": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
    },
}
