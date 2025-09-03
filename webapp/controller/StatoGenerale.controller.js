sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator"
], function (Controller, MessageToast, JSONModel, BusyIndicator) {
    "use strict";

    return Controller.extend("statoattivita.controller.StatoGenerale", {

        onInit: async function () {

            this._setServiceUrl();
            await this._loadGruppoUtenza();

            this.getView().setModel(new JSONModel({
                showFields: false,
                showRemoveFilterButton: false,
                busy: false,
                filterButtonIcon: "sap-icon://filter",
                filterButtonText: "Filtra",
                filterButtonType: "Transparent"
            }), "UI");

            this.sServiceUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            if (this.sServiceUrl.endsWith("/")) {
                this.sServiceUrl = this.sServiceUrl.slice(0, -1);
            }
            var oSegmentedButton = this.byId("mySegmentedButton");

            this._loadData(this._selectedGroup);
        },

        /**
         * Helper per mostrare/nascondere FilterBar e aggiornare pulsante
         */
        _toggleFilterBarState(bShow) {
            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/showFields", bShow);
            oUIModel.setProperty("/filterButtonIcon", bShow ? "sap-icon://hide" : "sap-icon://filter");
            oUIModel.setProperty("/filterButtonText", bShow ? "Nascondi Filtri" : "Filtra");
            oUIModel.setProperty("/filterButtonType", bShow ? "Emphasized" : "Transparent");
        },

        _setServiceUrl() {
            let sUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            this.sServiceUrl = sUrl.endsWith("/") ? sUrl.slice(0, -1) : sUrl;
        },

        async _loadGruppoUtenza() {
            var oUserModel = this.getOwnerComponent().getModel("user");
            var sEmail = oUserModel.getProperty("/email");
            let sUri;
            sUri = `${this.sServiceUrl}/ZGRUPPOSet?$filter=email eq '${sEmail}'`;
            try {
                const response = await axios.get(sUri);
                const aResults = response.data?.d?.results || [];

                if (aResults.length > 0) {
                    // Supponiamo che il servizio ritorni il campo "gruppo"
                    const sGruppoUtente = aResults[0].gruppo;
                    this._pm = aResults[0].pm;
                    // Salvo il gruppo per usi futuri
                    this._selectedGroup = sGruppoUtente;

                    this.byId("SegmentedButton").setSelectedKey(this._selectedGroup);
                    this._showOnlyButton(this._selectedGroup, sEmail);
                }

                return aResults;
            } catch (error) {
                console.error("Errore Caricamento Gruppo Utenza", error);
                MessageToast.show("Errore caricamento dati.");
            } finally {
            }
        },
        _showOnlyButton(sKeyToShow, email) {
            if(email !== "alessia.matera@technisblu.it" && this._pm !== "X"){
            // Recupera il SegmentedButton
            var oSegmentedButton = this.byId("SegmentedButton");

            // Itera su tutti gli items
            oSegmentedButton.getItems().forEach(function (oItem) {
                if (oItem.getKey() === sKeyToShow) {
                    oItem.setVisible(true);  // mostra quello scelto
                } else {
                    oItem.setVisible(false); // nasconde gli altri
                }
            
            });

            // Imposta anche la selezione sul pulsante visibile
            oSegmentedButton.setSelectedKey(sKeyToShow);
            }
        },

        /**
         * Carica dati principali e FilterBar
         */
        _loadData(sGruppo) {
            this._setBusy(true);
            this._fetchData(sGruppo)
                .then(results => {
                    this._originalTableData = { results };

                    // Aggiorna la FilterBar persona
                    this._setPersonaModel(results);

                    // Aggiorna la tabella principale
                    this.getView().setModel(new JSONModel({ results }), "ListaGruppo");

                    if (!results.length) {
                        MessageToast.show("Nessun dato trovato per i filtri specificati.");
                    }
                })
                .catch(error => console.error("Errore caricamento dati", error))
                .finally(() => {
                    this._setBusy(false);
                    this.getView().getModel("UI").setProperty("/showRemoveFilterButton", false);
                });
        },

        /**
         * Metodo generico per fetch dati
         */
        _fetchData(sGruppo) {
            const sUri = `${this.sServiceUrl}/ZLIST_GRUPPOSet?$filter=gruppo eq '${sGruppo}'`;
            return axios.get(sUri)
                .then(response => response.data?.d?.results || []);
        },

        /**
         * Popola il modello della FilterBar persona (senza eliminazione duplicati)
         */
        _setPersonaModel(results) {
            const filteredResults = results.map(item => ({
                key: `${item.nome}|${item.cognome}`,
                display: `${item.nome} ${item.cognome}`
            }));
            this.getView().setModel(new JSONModel({ results: filteredResults }), "personaDataModel");

            if (!filteredResults.length) {
                MessageToast.show("Nessun dato trovato per i filtri persona.");
            }
        },

        /**
         * Switch tra gruppi
         */
        onTableSwitch(oEvent) {
            const selectedKey = oEvent.getParameter("item").getKey();
            this._selectedGroup = selectedKey;
            this._resetFilters();
            this._loadData(selectedKey);
        },

        /**
         * Applica i filtri selezionati
         */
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
            this.getView().getModel("UI").setProperty("/showRemoveFilterButton", aSelected.length > 0);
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
            this.getView().getModel("UI").setProperty("/showRemoveFilterButton", false);
        },

        onToggleFilterBar() {
            const bShow = !this.getView().getModel("UI").getProperty("/showFields");
            this._toggleFilterBarState(bShow);
        },

        onRefreshTable() {
            this._resetFilters();
            this._toggleFilterBarState(false);
            this._loadData(this._selectedGroup || "FI");
            this._applyFilters();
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

        _setBusy(bFlag) {
            this.getView().getModel("UI").setProperty("/busy", bFlag);
        }
    });
});
