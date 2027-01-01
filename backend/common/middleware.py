class SearchEngineIndexingMiddleware:
    """Keep API responses out of search results."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path_info.startswith("/api/"):
            response.setdefault("X-Robots-Tag", "noindex")
        return response
