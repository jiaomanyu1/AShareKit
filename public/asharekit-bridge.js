(function () {
  // Browser mode (no pywebview) — use HTTP API via local server
  if (typeof window.pywebview === "undefined") {
    var apiBase = "/api/";
    if (location.protocol === "file:" || (location.port && location.port !== "8560")) {
      apiBase = "http://127.0.0.1:8560/api/";
    }
    window.asharekit = new Proxy(
      {},
      {
        get: function (target, name) {
          if (name === "then") return undefined;
          return function () {
            var args = arguments.length > 0 ? arguments[0] : {};
            return fetch(apiBase + name, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(args),
            }).then(function (r) {
              if (!r.ok) return { ok: false, message: "HTTP " + r.status };
              return r.json();
            });
          };
        },
      }
    );
    return;
  }

  // pywebview mode — use native JS bridge
  var queue = [];
  var ready = false;

  window.asharekit = new Proxy(
    {},
    {
      get: function (target, name) {
        if (name === "then") return undefined;
        return function () {
          var args = arguments;
          return new Promise(function (resolve, reject) {
            if (ready) {
              window.pywebview.api[name].apply(null, args).then(resolve, reject);
            } else {
              queue.push({ name: name, args: Array.from(args), resolve: resolve, reject: reject });
            }
          });
        };
      },
    }
  );

  function onReady() {
    ready = true;
    for (var i = 0; i < queue.length; i++) {
      var item = queue[i];
      window.pywebview.api[item.name].apply(null, item.args).then(item.resolve, item.reject);
    }
    queue = [];
  }

  if (window.pywebview && window.pywebview.api) {
    onReady();
  } else {
    window.addEventListener("pywebviewready", onReady);
  }
})();
