sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/BusyIndicator"
], function (Controller, MessageToast, JSONModel, BusyIndicator) {
    "use strict";

    return Controller.extend("statoattivita.controller.StatoGenerale", {

        onInit: async function () {
            this._initUIModel();
            this._setServiceUrl();
            await this._loadUserGroup();
            await this._loadData(this._selectedGroup);
        },

        /* =========================================================== */
        /* Public Event Handlers (richiamati dalla View)               */
        /* =========================================================== */

        onTableSwitch(oEvent) {
            const selectedKey = oEvent.getParameter("item").getKey();
            this._selectedGroup = selectedKey;
            this._resetFilters();
            this._loadData(selectedKey);
        },

        onPersonaFilterChange() {
            this._applyFilters();
        },

        onClearFilter() {
            this._resetFilters();
            if (this._originalTableData) {
                this._setModel(new JSONModel({ results: this._originalTableData.results }), "ListaGruppo");
            }
            MessageToast.show("Filtri rimossi con successo");
        },

        onToggleFilterBar() {
            const bShow = !this._getModel("UI").getProperty("/showFields");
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

        /* =========================================================== */
        /* Private Helpers                                             */
        /* =========================================================== */

        _initUIModel() {
            this.byId("SegmentedButton").setVisible(false);
            const oUIModel = new JSONModel({
                showFields: false,
                showRemoveFilterButton: false,
                busy: false,
                filterButtonIcon: "sap-icon://filter",
                filterButtonText: "Filtra",
                filterButtonType: "Transparent"
            });
            this._setModel(oUIModel, "UI");
        },

        _toggleFilterBarState(bShow) {
            this._setUIProperty("/showFields", bShow);
            this._setUIProperty("/filterButtonIcon", bShow ? "sap-icon://hide" : "sap-icon://filter");
            this._setUIProperty("/filterButtonText", bShow ? "Nascondi Filtri" : "Filtra");
            this._setUIProperty("/filterButtonType", bShow ? "Emphasized" : "Transparent");
        },

        _setServiceUrl() {
            let sUrl = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/statoServ/uri");
            this.sServiceUrl = sUrl.endsWith("/") ? sUrl.slice(0, -1) : sUrl;
        },

        async _loadUserGroup() {
            this._setBusy(true);
            const oUserModel = this.getOwnerComponent().getModel("user");
            const sEmail = oUserModel.getProperty("/email");
            const sUri = `${this.sServiceUrl}/ZGRUPPOSet?$filter=email eq '${sEmail}'`;

            try {
                const response = await axios.get(sUri);
                const aResults = response.data?.d?.results || [];

                if (aResults.length > 0) {
                    const sGruppoUtente = aResults[0].gruppo;
                    this._pm = aResults[0].pm;
                    this._selectedGroup = sGruppoUtente;

                    this._byId("SegmentedButton").setSelectedKey(this._selectedGroup);
                    this._filterSegmentedButtonItems(this._selectedGroup, sEmail);
                }

                return aResults;
            } catch (error) {
                console.error("Errore Caricamento Gruppo Utenza", error);
                MessageToast.show("Errore caricamento dati.");
            }
            finally {
                this._setBusy(false);
            }
        },

        _filterSegmentedButtonItems(sKeyToShow, email) {
            const oPage = this._byId("page");
            if (email !== "alessia.matera@technisblu.it" && this._pm !== "X") {
                const oSegmentedButton = this._byId("SegmentedButton");

                oSegmentedButton.setSelectedKey(sKeyToShow);
                this.byId("SegmentedButton").setVisible(false); 
                
               oPage.setTitle("Stato Gruppo" +' '+ sKeyToShow);
            }
            else {
                this.byId("SegmentedButton").setVisible(true);
                oPage.setTitle("Stato Gruppo");
            }
        },

        async _loadData(sGruppo) {
            this._setBusy(true);
            try {
                const results = (await this._fetchData(sGruppo)).map(item => ({
                    ...item,
                    personaKey: `${item.nome}|${item.cognome}`
                }));

                this._originalTableData = { results };
                this._updatePersonaFilterModel(results);
                this._setModel(new JSONModel({ results }), "ListaGruppo");

                if (!results.length) {
                    MessageToast.show("Nessun dato trovato per i filtri specificati.");
                }
            } catch (error) {
                console.error("Errore caricamento dati", error);
            } finally {
                this._setBusy(false);
                this._setUIProperty("/showRemoveFilterButton", false);
            }
        },

        async _fetchData(sGruppo) {
            const sUri = `${this.sServiceUrl}/ZLIST_GRUPPOSet?$filter=gruppo eq '${sGruppo}'`;
            const response = await axios.get(sUri);
            return response.data?.d?.results || [];
        },

        _updatePersonaFilterModel(results) {
            const personaList = results.map(item => ({
                key: item.personaKey,
                display: `${item.nome} ${item.cognome}`
            }));
            this._setModel(new JSONModel({ results: personaList }), "personaDataModel");

            if (!personaList.length) {
                MessageToast.show("Nessun dato trovato per i filtri persona.");
            }
        },

        _applyFilters() {
            if (!this._originalTableData) return;

            const aSelected = this._byId("personaSelect")?.getSelectedKeys() || [];
            let aFiltered = this._originalTableData.results;

            if (aSelected.length > 0) {
                aFiltered = aFiltered.filter(item => aSelected.includes(item.personaKey));
            }

            this._setModel(new JSONModel({ results: aFiltered }), "ListaGruppo");
            this._setUIProperty("/showRemoveFilterButton", aSelected.length > 0);
        },

        _resetFilters() {
            this._byId("personaSelect")?.removeAllSelectedItems();
            this._setUIProperty("/showRemoveFilterButton", false);
        },

        _setUIProperty(sPath, vValue) {
            this._getModel("UI").setProperty(sPath, vValue);
        },

        _setBusy(bFlag) {
            this._setUIProperty("/busy", bFlag);
        },

        /* =========================================================== */
        /* Shortcuts (alias per ridurre boilerplate)                   */
        /* =========================================================== */

        _getModel(sName) {
            return this.getView().getModel(sName);
        },

        _setModel(oModel, sName) {
            this.getView().setModel(oModel, sName);
        },

        _byId(sId) {
            return this.byId(sId);
        }
    });
});
