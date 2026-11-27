// GitHub Pages serves static files. All demo activity stays in this browser.
window.nexoDemo = function (path, options = {}) {
  const prefix = "nexo.pages." + location.pathname.replace(/\/index\.html$/, "/") + ".";
  const sessionKey = prefix + "session";
  const orderPrefix = prefix + "order.";
  const profile = { name: "Cliente de prueba", email: "" };
  const signedIn = sessionStorage.getItem(sessionKey) === "active";
  switch (path) {
    case "session":
      return { user: signedIn ? profile : null, mode: "pages" };
    case "login":
      sessionStorage.setItem(sessionKey, "active");
      return { user: profile };
    case "logout":
      sessionStorage.removeItem(sessionKey);
      return { ok: true };
    case "orders": {
      if (!signedIn) throw Error("Ingresá a la cuenta de prueba para ver tus pedidos.");
      const orders = Object.keys(localStorage)
        .filter(key => key.startsWith(orderPrefix))
        .map(key => JSON.parse(localStorage.getItem(key)))
        .filter(order => order.account)
        .sort((a, b) => b.created.localeCompare(a.created));
      return { orders };
    }
    case "checkout": {
      const { key, items, method } = JSON.parse(options.body);
      if (!["card", "transfer"].includes(method) || !items?.length) {
        throw Error("Revisá el carrito y elegí un medio de pago.");
      }
      const storageKey = orderPrefix + key;
      const previous = localStorage.getItem(storageKey);
      if (previous) return { order: JSON.parse(previous) };
      let total = 0;
      for (const { id, qty } of items) {
        const product = PRODUCTS.find(p => p.id === id);
        if (!product || !Number.isInteger(qty) || qty < 1 || qty > 99) {
          throw Error("Revisá las cantidades del carrito.");
        }
        total += product.price * qty;
      }
      const order = {
        code: "NX-" + key.slice(0, 8).toUpperCase(),
        created: new Date().toISOString(), method, total, account: signedIn
      };
      localStorage.setItem(storageKey, JSON.stringify(order));
      return { order };
    }
    default:
      throw Error("Operación de demostración desconocida.");
  }
};
