/* Descobre qual loja pertence ao endereço (domínio) aberto no navegador.
   Retorna: { id, name, active, legacy_assets }  |  null (domínio não cadastrado)  |  { erro } (falha de rede/banco).
   A resposta é guardada: loja.js e admin.js chamam várias vezes, mas o banco é consultado uma vez só. */
window.resolverLoja = function (db) {
  if (!window.__lojaPromessa) {
    window.__lojaPromessa = (async () => {
      try {
        const r = await db.rpc("resolve_store", { p_host: location.hostname });
        if (r.error) return { erro: r.error.message };
        return (r.data && r.data[0]) || null;
      } catch (e) { return { erro: e.message || "sem conexão" }; }
    })();
  }
  return window.__lojaPromessa;
};
