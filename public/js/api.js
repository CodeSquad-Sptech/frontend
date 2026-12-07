(function () {
    const fetchOriginal = window.fetch.bind(window);

    window.fetch = function (url, options = {}) {
        const token = sessionStorage.getItem("evolua_token");

        if (!token) {
            return fetchOriginal(url, options);
        }

        const endereco = new URL(
            typeof url === "string" ? url : url.url,
            window.location.origin
        );

        if (endereco.origin !== window.location.origin) {
            return fetchOriginal(url, options);
        }

        const headers = new Headers(
            options.headers || (url instanceof Request ? url.headers : {})
        );

        headers.set("Authorization", "Bearer " + token);

        return fetchOriginal(url, {
            ...options,
            headers
        });
    };
})();