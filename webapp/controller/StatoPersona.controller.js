sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/json/JSONModel",
    "statoattivita/controller/formatter",
], function (Controller, History, MessageToast, BusyIndicator, JSONModel, formatter) {
    "use strict";

    return Controller.extend("statoattivita.controller.StatoPersona", {

        formatter: formatter,

        onInit() {
            this._setServiceUrl();

            // Modello UI per mostrare/nascondere filtri e ID chiusi
            this.getView().setModel(new JSONModel({ showFields: false, showIDChiusi: false }), "UI");

            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("StatoPersona").attachPatternMatched(this._onObjectMatched, this);
        },

        _setServiceUrl() {
            let sUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            this.sServiceUrl = sUrl.endsWith("/") ? sUrl.slice(0, -1) : sUrl;
        },

        _decodeParam(param) {
            return param ? decodeURIComponent(param) : "";
        },

        _setPersonaModel(nome, cognome) {
            const oModel = new JSONModel({ NomePersona: `Stato ${nome} ${cognome}` });
            this.getView().setModel(oModel, "NomePersona");
        },

        async _loadData(sEmail,bShowIDChiusi) {
            let sUri;
            if (bShowIDChiusi == true) {
 sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}' `;
            }
            else{
 sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}' and IDstato ne 'CHIU'`;
            };
            
            try {
                const response = await axios.get(sUri);
                return response.data?.d?.results || [];
            } catch (error) {
                console.error("Errore caricamento dati", error);
                MessageToast.show("Errore nel caricamento dei dati.");
                return [];
            }
        },

        async _loadTableData(sEmail,bShowIDChiusi) {
            const results = await this._loadData(sEmail,bShowIDChiusi);
            this._originalTableData = { results };
            this.getView().setModel(new JSONModel({ results }), "DettaglioPersona");

            if (!results.length) {
                MessageToast.show("Nessun dato trovato per i filtri specificati.");
            }
        },

        async _loadFiltroData(sEmail,bShowIDChiusi) {
            const results = await this._loadData(sEmail,bShowIDChiusi);
            const clientiUnici = [...new Set(results.map(r => r.cliente))]
                .filter(c => !!c)
                .map(c => ({ cliente: c }));
            this.getView().setModel(new JSONModel({ results: clientiUnici }), "filtroData");
        },

        // --- Gestione toggle Filter Bar ---
        onToggleFilterBar() {
            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/showFields", !oUIModel.getProperty("/showFields"));
            this._updateUIState();
        },

        // --- Gestione toggle ID Chiusi ---
        async OnToggleIDChiusi() {
            const oUIModel = this.getView().getModel("UI");
            


            oUIModel.setProperty("/showIDChiusi", !oUIModel.getProperty("/showIDChiusi"));

            const bShowIDChiusi = oUIModel.getProperty("/showIDChiusi");

             this._showBusyIndicator();
            try {
                await this._loadTableData(this._currentEmail, bShowIDChiusi);
                await this._loadFiltroData(this._currentEmail, bShowIDChiusi);
                this._updateUIState();
            } catch (error) {
                console.error("Errore aggiornamento tabella:", error);
                MessageToast.show("Errore nel refresh dei dati.");
            } finally {
                this._hideBusyIndicator();
            }

            
        },

        // --- Gestione filtri ---
        onFilterChange(oEvent) {
            const aSelectedKeys = oEvent.getSource().getSelectedItems().map(item => item.getKey());
            const aFiltered = (this._originalTableData?.results || []).filter(item =>
                aSelectedKeys.length ? aSelectedKeys.includes(item.cliente) : true
            );
            this.getView().setModel(new JSONModel({ results: aFiltered }), "DettaglioPersona");
            this._updateUIState();
        },

        onClearFilter() {
            const oMultiComboBox = this.byId("nomeSelectPersona");
            if (oMultiComboBox) oMultiComboBox.removeAllSelectedItems();

            if (this._originalTableData) {
                this.getView().setModel(new JSONModel({ results: this._originalTableData.results }), "DettaglioPersona");
            }

            this._updateUIState();
            MessageToast.show("Filtri rimossi con successo");
        },

        async onRefreshTable() {
            this._showBusyIndicator();
            try {
                await this._loadTableData(this._currentEmail, false);
                await this._loadFiltroData(this._currentEmail, false);
                this._updateUIState();
            } catch (error) {
                console.error("Errore aggiornamento tabella:", error);
                MessageToast.show("Errore nel refresh dei dati.");
            } finally {
                this._hideBusyIndicator();
            }
        },

        async _onObjectMatched(oEvent) {
            this._showBusyIndicator();

            const args = oEvent.getParameter("arguments") || {};
            const sEmail = this._decodeParam(args.email);
            const sNome = this._decodeParam(args.nome);
            const sCognome = this._decodeParam(args.cognome);
            const sNumPic = this._decodeParam(args.num_pic);
            const sNumWait = this._decodeParam(args.num_wait);
            const sNumWip =  this._decodeParam(args.num_wip);

            this._currentEmail = sEmail;

            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/attivitaInfo", 
                `In WIP: ${sNumWip}  | In attesa: ${sNumWait} | Da prendere in carico: ${sNumPic}`);

            this._setPersonaModel(sNome, sCognome);

            if (!sEmail) {
                MessageToast.show("Parametro email non valido o mancante.");
                this._hideBusyIndicator();
                return;
            }

            try {
                await this._loadTableData(sEmail, false);
                await this._loadFiltroData(sEmail, false);
                this._updateUIState();
            } catch (error) {
                console.error("Errore caricamento dati:", error);
                MessageToast.show("Errore nel caricamento dei dati.");
            } finally {
                this._hideBusyIndicator();
            }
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

        // --- Aggiorna stato di tutti i pulsanti ---
        _updateUIState() {
            const oUIModel = this.getView().getModel("UI");
            const bShowFilters = oUIModel.getProperty("/showFields");
            const bShowIDChiusi = oUIModel.getProperty("/showIDChiusi");

            // Pulsante Filtri
            const oFilterButton = this.byId("idBottoneFiltriP");
            if (oFilterButton) {
                oFilterButton.setText(bShowFilters ? "Nascondi Filtri" : "Filtra");
                oFilterButton.setIcon(bShowFilters ? "sap-icon://collapse-group" : "sap-icon://filter");
                oFilterButton.setType(bShowFilters ? "Emphasized" : "Transparent");
            }

            // Pulsante ID Chiusi
            const oIDButton = this.byId("ButtonTicketChiusi");
            if (oIDButton) {
                oIDButton.setText(bShowIDChiusi ? "Nascondi ID Chiusi" : "Mostra ID Chiusi");
                oIDButton.setIcon(bShowIDChiusi ? "sap-icon://hide" : "sap-icon://show");
                oIDButton.setType(bShowIDChiusi ? "Emphasized" : "Transparent");
            }

            // Pulsante Rimuovi Filtri
            const oMultiComboBox = this.byId("nomeSelectPersona");
            const aSelectedKeys = oMultiComboBox
                ? oMultiComboBox.getSelectedItems().map(item => item.getKey())
                : [];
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
