sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator"
], function (Controller, MessageToast, JSONModel, BusyIndicator) {
    "use strict";

    return Controller.extend("statoattivita.controller.StatoGenerale", {

        onInit() {
            this._showBusyIndicator();

            this._selectedGroup = "FI";

            this.getView().setModel(new JSONModel({ showFields: false }), "UI");

            this.sServiceUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            if (this.sServiceUrl.endsWith("/")) {
                this.sServiceUrl = this.sServiceUrl.slice(0, -1);
            }

            Promise.all([
                this.onLoadPersonaSet(this._selectedGroup),
                this.loadTable(this._selectedGroup)
            ]).finally(() => {
                this._hideBusyIndicator();
                this.byId("idBottoneRimuoviFiltri")?.setVisible(false);
            });
        },

        // Carica lista persone (Nome+Cognome)
        onLoadPersonaSet(sGruppo) {
            const sUri = `${this.sServiceUrl}/ZLIST_GRUPPOSet?$filter=gruppo eq '${sGruppo}'`;

            return axios.get(sUri)
                .then(response => {
                    const results = response.data?.d?.results || [];

                    const unique = [];
                    const filteredResults = results.filter(item => {
                        const key = `${item.nome} ${item.cognome}`;
                        if (!unique.includes(key)) {
                            unique.push(key);
                            return true;
                        }
                        return false;
                    }).map(item => ({
                        key: `${item.nome}|${item.cognome}`,
                        display: `${item.nome} ${item.cognome}`
                    }));

                    this.getView().setModel(new JSONModel({ results: filteredResults }), "personaDataModel");

                    if (!filteredResults.length) {
                        MessageToast.show("Nessun dato trovato per i filtri persona.");
                    }
                })
                .catch(error => {
                    console.error("Errore Caricamento dati filtro persona", error);
                });
        },

        loadTable(sGruppo) {
            const sUri = `${this.sServiceUrl}/ZLIST_GRUPPOSet?$filter=gruppo eq '${sGruppo}'`;

            return axios.get(sUri)
                .then(response => {
                    const results = response.data?.d?.results || [];

                    results.sort((a, b) => {
                        if (a.idle === "X" && b.idle !== "X") return -1;
                        if (a.idle !== "X" && b.idle === "X") return 1;
                        return 0;
                    });

                    this._originalTableData = { results };

                    this.getView().setModel(new JSONModel({ results }), "ListaGruppo");

                    if (!results.length) {
                        MessageToast.show("Nessun dato trovato per i filtri specificati.");
                    }
                })
                .catch(error => {
                    console.error("Errore Caricamento dati Stato Gruppo", error);
                });
        },

        onTableSwitch(oEvent) {
            this._showBusyIndicator();

            const selectedKey = oEvent.getParameter("item").getKey();
            this._selectedGroup = selectedKey;

            this._resetFilters();

            Promise.all([
                this.onLoadPersonaSet(selectedKey),
                this.loadTable(selectedKey)
            ]).finally(() => {
                this._hideBusyIndicator();
            });
        },

        _applyFilters() {
            if (!this._originalTableData) return;

            const aSelected = this.byId("personaSelect")?.getSelectedKeys() || [];

            let aFiltered = this._originalTableData.results;

            if (aSelected.length > 0) {
                aFiltered = aFiltered.filter(item => {
                    const key = `${item.nome}|${item.cognome}`;
                    return aSelected.includes(key);
                });
            }

            this.getView().setModel(new JSONModel({ results: aFiltered }), "ListaGruppo");

            this.byId("idBottoneRimuoviFiltri")?.setVisible(aSelected.length > 0);
        },

        onPersonaFilterChange() {
            this._applyFilters();
        },

        onClearFilter() {
            this._resetFilters();

            if (this._originalTableData) {
                this.getView().setModel(new JSONModel({ results: this._originalTableData.results }), "ListaGruppo");
            }

            MessageToast.show("Filtri rimossi con successo");
        },

        _resetFilters() {
            this.byId("personaSelect")?.removeAllSelectedItems();
            this.byId("idBottoneRimuoviFiltri")?.setVisible(false);
        },

        onToggleFilterBar() {
            const oUIModel = this.getView().getModel("UI");
            const bCurrent = oUIModel.getProperty("/showFields");
            const bNewState = !bCurrent;

            oUIModel.setProperty("/showFields", bNewState);

            const oButton = this.byId("idBottoneFiltri");
            if (oButton) {
                oButton.setText(bNewState ? "Nascondi Filtri" : "Filtra");
                oButton.setIcon(bNewState ? "sap-icon://hide" : "sap-icon://filter");
                oButton.setType(bNewState ? "Emphasized" : "Transparent");
            }
        },

        onRefreshTable() {
            this._showBusyIndicator();

            const selectedGroup = this._selectedGroup || "FI";

            Promise.all([
                this.onLoadPersonaSet(selectedGroup),
                this.loadTable(selectedGroup)
            ]).then(() => {
                this._applyFilters();
            }).finally(() => {
                this._hideBusyIndicator();
            });
        },

        onShowDetail(oEvent) {
            const oButton = oEvent.getSource();
            const oContext = oButton.getBindingContext("ListaGruppo");
            if (!oContext) {
                MessageToast.show("Dettaglio non disponibile");
                return;
            }

            const oData = oContext.getObject();

            this.getOwnerComponent().getRouter().navTo("StatoPersona", {
                email: encodeURIComponent(oData.email || ""),
                nome: encodeURIComponent(oData.nome || ""),
                cognome: encodeURIComponent(oData.cognome || ""),
                num_pic: encodeURIComponent(oData.num_pic || ""), 
                num_wait: encodeURIComponent(oData.num_wait || ""),
                num_wip: encodeURIComponent(oData.num_wip || "")
            });
        },

        _showBusyIndicator() {
            BusyIndicator.show(0);
        },

        _hideBusyIndicator() {
            BusyIndicator.hide();
        }
    });
});
