/*global QUnit*/

sap.ui.define([
	"statoattivita/controller/StatoGenerale.controller"
], function (Controller) {
	"use strict";

	QUnit.module("StatoGenerale Controller");

	QUnit.test("I should test the StatoGenerale controller", function (assert) {
		var oAppController = new Controller();
		oAppController.onInit();
		assert.ok(oAppController);
	});

});
