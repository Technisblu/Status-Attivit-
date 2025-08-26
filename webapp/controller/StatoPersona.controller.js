sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/json/JSONModel",
    "statoattivita/controller/formatter"  // Import formatter
], function (Controller, History, MessageToast, BusyIndicator, JSONModel, formatter) {
    "use strict";

    return Controller.extend("statoattivita.controller.StatoPersona", {

        formatter: formatter, // Espongo il formatter alla view

        onInit() {
            this._setServiceUrl();

            // Modello UI per mostrare/nascondere i filtri
            this.getView().setModel(new JSONModel({ showFields: false }), "UI");

            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("StatoPersona").attachPatternMatched(this._onObjectMatched, this);
        },

        _setServiceUrl() {
            let sUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            this.sServiceUrl = sUrl.endsWith("/") ? sUrl.slice(0, -1) : sUrl;
        },

        _onObjectMatched(oEvent) {
            this._showBusyIndicator();

            const args = oEvent.getParameter("arguments") || {};

            const sEmail = this._decodeParam(args.email);
            const sNome = this._decodeParam(args.nome);
            const sCognome = this._decodeParam(args.cognome);
            const sNumPic = this._decodeParam(args.num_pic);
            const sNumWait = this._decodeParam(args.num_wait);
            const sNumWip =  this._decodeParam(args.num_wip);

            this._currentEmail = sEmail; // Salvo per refresh

            // Aggiorna modello UI
const oUIModel = this.getView().getModel("UI");
oUIModel.setProperty("/attivitaInfo", 
    `In WIP: ${sNumWip}  | In attesa: ${sNumWait} | Da prendere in carico: ${sNumPic}`);


            this._setPersonaModel(sNome, sCognome);

            if (!sEmail) {
                MessageToast.show("Parametro email non valido o mancante.");
                this._hideBusyIndicator();
                return;
            }

            Promise.all([
                this._loadTableData(sEmail),
                this._loadFiltroData(sEmail)
            ]).then(() => {
                const oMultiComboBox = this.byId("nomeSelectPersona");
                const aSelectedKeys = oMultiComboBox
                    ? oMultiComboBox.getSelectedItems().map(item => item.getKey())
                    : [];
                this._updateFilterButtonStatus(aSelectedKeys);
            }).finally(() => {
                this._hideBusyIndicator();
            });
        },

        _decodeParam(param) {
            return param ? decodeURIComponent(param) : "";
        },

        _setPersonaModel(nome, cognome) {
            const oModel = new JSONModel({ NomePersona: `Stato ${nome} ${cognome}` });
            this.getView().setModel(oModel, "NomePersona");
        },

        _loadTableData(sEmail) {
            const sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}'`;

            return axios.get(sUri)
                .then(response => {
                    const results = response.data?.d?.results || [];
                    this._originalTableData = { results };

                    this.getView().setModel(new JSONModel({ results }), "DettaglioPersona");

                    if (!results.length) {
                        MessageToast.show("Nessun dato trovato per i filtri specificati.");
                    }
                })
                .catch(error => {
                    console.error("Errore caricamento dati Stato Persona", error);
                    MessageToast.show("Errore nel caricamento dei dati.");
                });
        },

        _loadFiltroData(sEmail) {
            const sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}'`;

            return axios.get(sUri)
                .then(response => {
                    const results = response.data?.d?.results || [];
                    // Distillato elenco univoco clienti
                    const clientiUnici = [...new Set(results.map(r => r.cliente))]
                        .filter(c => !!c)
                        .map(c => ({ cliente: c }));

                    const oModel = new JSONModel({ results: clientiUnici });
                    this.getView().setModel(oModel, "filtroData");
                })
                .catch(error => {
                    console.error("Errore caricamento filtri cliente", error);
                });
        },

        onToggleFilterBar() {
            const oUIModel = this.getView().getModel("UI");
            const bCurrent = oUIModel.getProperty("/showFields");
            const bNewState = !bCurrent;

            oUIModel.setProperty("/showFields", bNewState);

            const oButton = this.byId("idBottoneFiltriP");
            if (oButton) {
                oButton.setText(bNewState ? "Nascondi Filtri" : "Filtra");
                oButton.setIcon(bNewState ? "sap-icon://collapse-group" : "sap-icon://filter");
                oButton.setType(bNewState ? "Emphasized" : "Transparent");
            }
        },

        OnToggleIDChiusi() {
            const oUIModel = this.getView().getModel("UI");

            const bNewState = !bCurrent;

            const oButton = this.byId("ButtonTicketChiusi");
            if (oButton) {
                oButton.setText(bNewState ? "Nascondi ID Chiusi" : "Mostra ID Chiusi");
                oButton.setIcon(bNewState ? "sap-icon://hide" : "sap-icon://show");
                oButton.setType(bNewState ? "Emphasized" : "Transparent");
            }
        },

        onFilterChange(oEvent) {
            const aSelectedKeys = oEvent.getSource().getSelectedItems().map(item => item.getKey());

            if (!this._originalTableData) return;

            const aFiltered = aSelectedKeys.length
                ? this._originalTableData.results.filter(item => aSelectedKeys.includes(item.cliente))
                : this._originalTableData.results;

            this.getView().setModel(new JSONModel({ results: aFiltered }), "DettaglioPersona");

            this._updateFilterButtonStatus(aSelectedKeys);
        },

        onClearFilter() {
            const oMultiComboBox = this.byId("nomeSelectPersona");
            if (oMultiComboBox) {
                oMultiComboBox.removeAllSelectedItems();
            }

            if (this._originalTableData) {
                this.getView().setModel(new JSONModel({ results: this._originalTableData.results }), "DettaglioPersona");
            }

            this._updateFilterButtonStatus([]);

            MessageToast.show("Filtri rimossi con successo");
        },

        onRefreshTable() {
            this._showBusyIndicator();

            const sEmail = this._currentEmail;

            Promise.all([
                this._loadTableData(sEmail),
                this._loadFiltroData(sEmail)
            ]).then(() => {
                const oMultiComboBox = this.byId("nomeSelectPersona");
                const aSelectedKeys = oMultiComboBox
                    ? oMultiComboBox.getSelectedItems().map(item => item.getKey())
                    : [];

                if (aSelectedKeys.length && this._originalTableData) {
                    const aFiltered = this._originalTableData.results.filter(item =>
                        aSelectedKeys.includes(item.cliente)
                    );
                    this.getView().setModel(new JSONModel({ results: aFiltered }), "DettaglioPersona");
                }
                this._updateFilterButtonStatus(aSelectedKeys);
            }).finally(() => {
                this._hideBusyIndicator();
            });
        },

        onShowDetail(oEvent) {
            const oContext = oEvent.getSource().getBindingContext("DettaglioPersona");
            if (!oContext) {
                MessageToast.show("Dettaglio non disponibile");
                return;
            }

            const oData = oContext.getObject();
            MessageToast.show(`Mostra dettagli per ticket ${oData.ticket}`);
        },

        _updateFilterButtonStatus(aSelectedKeys) {
            const oRemoveButton = this.byId("idBottoneRimuoviFiltriP");
            if (oRemoveButton) {
                oRemoveButton.setVisible(aSelectedKeys.length > 0);
            }
        },

        _showBusyIndicator() {
            BusyIndicator.show(0);
        },

        _hideBusyIndicator() {
            BusyIndicator.hide();
        }
    });
});
