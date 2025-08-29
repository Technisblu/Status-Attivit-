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

            this.getView().setModel(new JSONModel({
                showFields: false,
                showIDChiusi: false
            }), "UI");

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

        async _loadData(sEmail) {
            let sUri;
            const oUIModel = this.getView().getModel("UI");
            const bShowIDChiusi = oUIModel.getProperty("/showIDChiusi");
            if (bShowIDChiusi) {
                sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}'`;
            } else {
                sUri = `${this.sServiceUrl}/ZDET_PERSONASet?$filter=email eq '${sEmail}' and IDstato ne 'CHIU'`;
            }

            try {
                const response = await axios.get(sUri);
                return response.data?.d?.results || [];
            } catch (error) {
                console.error("Errore caricamento dati", error);
                MessageToast.show("Errore nel caricamento dei dati.");
                return [];
            }
        },

        async _loadTableData(sEmail) {
            const results = await this._loadData(sEmail);
            this._originalTableData = { results };
            this.getView().setModel(new JSONModel({ results }), "DettaglioPersona");

            if (!results.length) {
                MessageToast.show("Nessun dato trovato per i filtri specificati.");
            }
        },

        // --- Update filters from table data ---
        _updateFiltersFromTable(aFilteredData) {
            const clientiUnici = [...new Set(aFilteredData.map(r => r.cliente))]
                .filter(c => !!c)
                .map(c => ({ cliente: c }));
            const ticketsUnici = [...new Set(aFilteredData.map(r => r.ticket))]
                .filter(t => !!t)
                .map(t => ({ ticket: t }));
            const statiUnici = [...new Set(aFilteredData.map(r => r.stato))]
                .filter(s => !!s)
                .map(s => ({ stato: s }));

            // Aggiorna i modelli dei filtri
            this.getView().setModel(new JSONModel({ results: clientiUnici }), "filtroData");
            this.getView().setModel(new JSONModel({ results: ticketsUnici }), "filtroTicket");
            this.getView().setModel(new JSONModel({ results: statiUnici }), "filtroStato");
        },

        // --- Toggle FilterBar ---
        onToggleFilterBar() {
            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/showFields", !oUIModel.getProperty("/showFields"));
            this._updateUIState();
        },

        // --- Toggle ID Chiusi ---
        async OnToggleIDChiusi() {
            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/showIDChiusi", !oUIModel.getProperty("/showIDChiusi"));

            this._showBusyIndicator();
            try {
                await this._loadTableData(this._currentEmail);
                this._updateFiltersFromTable(this._originalTableData.results);
                this._updateUIState();
            } catch (error) {
                console.error("Errore aggiornamento tabella:", error);
                MessageToast.show("Errore nel refresh dei dati.");
            } finally {
                this._hideBusyIndicator();
            }
        },

        // --- SEARCH con aggiornamento dinamico dei filtri ---
        onSearch() {
            this._showBusyIndicator();
            try {
                const oView = this.getView();
                const aOriginal = this._originalTableData?.results || [];

                if (!aOriginal.length) {
                    MessageToast.show("Nessun dato disponibile per la ricerca.");
                    return;
                }

                const oMultiCliente = this.byId("MulticomboRisorsa");
                const oMultiTicket  = this.byId("MulticomboTicket");
                const oMultiStato   = this.byId("MulticomboStato");

                const aClienti = oMultiCliente ? oMultiCliente.getSelectedItems().map(i => i.getKey()) : [];
                const aTickets = oMultiTicket  ? oMultiTicket.getSelectedItems().map(i => i.getKey()) : [];
                const aStati   = oMultiStato   ? oMultiStato.getSelectedItems().map(i => i.getKey()) : [];

                // Filtra i dati della tabella
                const aFiltered = aOriginal.filter(item => {
                    const matchCliente = aClienti.length ? aClienti.includes(item.cliente) : true;
                    const matchTicket  = aTickets.length ? aTickets.includes(item.ticket) : true;
                    const matchStato   = aStati.length   ? aStati.includes(item.stato)   : true;
                    return matchCliente && matchTicket && matchStato;
                });

                // Aggiorna la tabella
                oView.setModel(new JSONModel({ results: aFiltered }), "DettaglioPersona");

                // Aggiorna i filtri basati sui dati filtrati
                this._updateFiltersFromTable(aFiltered);

                const oRemoveButton = this.byId("idBottoneRimuoviFiltriP");
                if (oRemoveButton) {
                    oRemoveButton.setVisible(aClienti.length > 0 || aTickets.length > 0 || aStati.length > 0);
                }

                this._updateUIState();

            } catch (err) {
                console.error("Errore in onSearch:", err);
                MessageToast.show("Errore durante la ricerca.");
            } finally {
                this._hideBusyIndicator();
            }
        },

        // --- Filtri change ---
        onFilterGruppoChange() { this.onSearch(); },
        onFilterTicketChange() { this.onSearch(); },
        onFilterStatoChange()  { this.onSearch(); },

        // --- Clear Filters ---
        _clearCombobox(multicomboId) {
            const oMulti = this.byId(multicomboId);
            if (!oMulti) return;
            if (typeof oMulti.removeAllSelectedItems === "function") {
                oMulti.removeAllSelectedItems();
            }
            if (typeof oMulti.setValue === "function") {
                oMulti.setValue("");
            }
        },

        onClearFilter() {
            this._clearCombobox("MulticomboRisorsa");
            this._clearCombobox("MulticomboTicket");
            this._clearCombobox("MulticomboStato");

            if (this._originalTableData) {
                this.getView().setModel(new JSONModel({ results: this._originalTableData.results }), "DettaglioPersona");
                this._updateFiltersFromTable(this._originalTableData.results);
            }

            const oRemoveButton = this.byId("idBottoneRimuoviFiltriP");
            if (oRemoveButton) oRemoveButton.setVisible(false);

            this._updateUIState();
            MessageToast.show("Filtri rimossi con successo");
        },

        // --- Refresh ---
        async onRefreshTable() {
            this._showBusyIndicator();
            try {
                this.onClearFilter();

                const oUIModel = this.getView().getModel("UI");
                oUIModel.setProperty("/showFields", false);

                await this._loadTableData(this._currentEmail);
                this._updateFiltersFromTable(this._originalTableData.results);
                this._updateUIState();
            } catch (error) {
                console.error("Errore aggiornamento tabella:", error);
                MessageToast.show("Errore nel refresh dei dati.");
            } finally {
                this._hideBusyIndicator();
            }
        },

        // --- Routing ---
        async _onObjectMatched(oEvent) {
            this._showBusyIndicator();

            const args = oEvent.getParameter("arguments") || {};
            const sEmail = this._decodeParam(args.email);
            const sNome = this._decodeParam(args.nome);
            const sCognome = this._decodeParam(args.cognome);
            const sNumPic = this._decodeParam(args.num_pic);
            const sNumWait = this._decodeParam(args.num_wait);
            const sNumWip = this._decodeParam(args.num_wip);

            this._currentEmail = sEmail;

            const oUIModel = this.getView().getModel("UI");
            oUIModel.setProperty("/attivitaInfo",
                `In WIP: ${sNumWip}  | In attesa: ${sNumWait} | Da prendere in carico: ${sNumPic}`);
            oUIModel.setProperty("/showIDChiusi", false);

            this._setPersonaModel(sNome, sCognome);

            if (!sEmail) {
                MessageToast.show("Parametro email non valido o mancante.");
                this._hideBusyIndicator();
                return;
            }

            try {
                await this._loadTableData(sEmail);
                this._updateFiltersFromTable(this._originalTableData.results);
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

        // --- Aggiorna stato pulsanti ---
        _updateUIState() {
            const oUIModel = this.getView().getModel("UI");
            const bShowFilters = oUIModel.getProperty("/showFields");
            const bShowIDChiusi = oUIModel.getProperty("/showIDChiusi");

            const oFilterButton = this.byId("idBottoneFiltriP");
            if (oFilterButton) {
                oFilterButton.setText(bShowFilters ? "Nascondi Filtri" : "Filtra");
                oFilterButton.setIcon(bShowFilters ? "sap-icon://collapse-group" : "sap-icon://filter");
                oFilterButton.setType(bShowFilters ? "Emphasized" : "Transparent");
            }

            const oIDButton = this.byId("ButtonTicketChiusi");
            if (oIDButton) {
                oIDButton.setText(bShowIDChiusi ? "Nascondi ID Chiusi" : "Mostra ID Chiusi");
                oIDButton.setIcon(bShowIDChiusi ? "sap-icon://hide" : "sap-icon://show");
                oIDButton.setType(bShowIDChiusi ? "Emphasized" : "Transparent");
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
