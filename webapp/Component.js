sap.ui.define([
    "sap/ui/core/UIComponent",
    "statoattivita/model/models"
], (UIComponent, models) => {
    "use strict";

    return UIComponent.extend("statoattivita.Component", {
        metadata: {
            manifest: "json",
            interfaces: [
                "sap.ui.core.IAsyncContentCreation"
            ]
        },

        init() {
        // call the base component's init function
        UIComponent.prototype.init.apply(this, arguments);

        // set the device model
        this.setModel(models.createDeviceModel(), "device");

        // enable routing
        this.getRouter().initialize();

        var email = null;

        // Caso: Work Zone (live)
        if (sap.ushell && sap.ushell.Container) {
            email = sap.ushell.Container.getUser().getEmail();
        }

        // Caso: sviluppo locale (fallback)
        if (!email) {
            email = "simone.battilocchi@technisblu.it"; // <-- imposta qui l'email di test
            console.warn("Usando email mock:", email);
        }

        // Navigazione automatica solo se email è valorizzata
        if (email) {
            // Salva email in un model globale se ti serve
            this.getRouter().navTo("Client"); // o la view iniziale desiderata
        }

        var oUserModel = new sap.ui.model.json.JSONModel({
            email: email
        });
        this.setModel(oUserModel, "user");  // nome 'user' è arbitrario
        }
    });
});