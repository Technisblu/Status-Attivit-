sap.ui.define([], function () {
    "use strict";

    return {
        formatDate: function (sDate) {
            if (!sDate || sDate.length !== 8) {
                return sDate; // ritorna originale se non valido
            }
            const year = sDate.substring(0, 4);
            const month = sDate.substring(4, 6);
            const day = sDate.substring(6, 8);

            return `${day}/${month}/${year}`;
        },
        formatFullName: function(nome, cognome) {
            if (!nome && !cognome) {
                return "";
            }
            return (nome || "") + " " + (cognome || "");
        },
    };
});
