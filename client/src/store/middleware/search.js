import { MIN, MAX, CONSTRAINED, FIXED } from '../actionTypes';
import { inject, changeSymbolValue, setSymbolFlag, enableDispatcher, changeInputSymbolValues, changeResultTerminationCondition, changeResultSearchCompleted } from '../actions';
import { patsh } from './patsh';
import { shadow_store } from '../store';
import { getStandardWireDiameterCandidates } from '../../designtypes/Spring/standardWireSizes';

// Search
export function search(store, objmin, merit) {
//    console.log('Search occurred');
//    console.log('Entering search store=',store,'objmin=',objmin,'merit=',merit);
//    console.trace();

    var store_state = store.getState();
    var store_state_clone = JSON.parse(JSON.stringify(store_state)); // Make deep clone
    shadow_store.dispatch(inject(store_state_clone)); // This turns off the dispatcher!
    var shadow_store_state = shadow_store.getState();
//    console.log('shadow_store_state=',shadow_store_state);

    // Compress P into PC
    var element;
    var pc = [];
    for (let i = 0; i < shadow_store_state.model.symbol_table.length; i++) {
      element = shadow_store_state.model.symbol_table[i];
      if (element.type === "equationset" && element.input) { // Only Independent Variable, skip Dependent and Calc Input
        if (!(element.lmin & FIXED)) { // Only Free
            pc.push(element.value);
        }
      }
    }

    var obj = store_state.model.result.objective_value;
    if (pc.length === 0) {
      store.dispatch(changeResultTerminationCondition('Cannot Search because there are no free independent variables. See "No free independent variables" Help button in Alerts for more information.'));
//    console.log('Exiting search p=',p,'ncode=',ncode,'obj=',obj);
      return obj;
    }
    var inverted_constraint_message = '';
    store_state.model.symbol_table.forEach((element) => { // For each Symbol Table "equationset" entry
      if (element.type !== undefined && element.type === "equationset" && (element.lmin & CONSTRAINED) && (element.lmax & CONSTRAINED) && element.cmin > element.cmax) {
        inverted_constraint_message += element.name+', ';
        return; // return from forEach
      }
    });
    if (inverted_constraint_message.length > 0) {
      inverted_constraint_message = inverted_constraint_message.substring(0, inverted_constraint_message.length-2);
      inverted_constraint_message += ' constraints are inconsistent. See "INVERTED CONSTRAINT RANGE" Help button in Alerts for more information.';
      store.dispatch(changeResultTerminationCondition(inverted_constraint_message));
      var obj = store_state.model.result.objective_value;
//    console.log('Exiting search p=',p,'ncode=',ncode,'obj=',obj);
      return obj;
    }
    if (!Number.isFinite(obj)) {
      store.dispatch(changeResultTerminationCondition('This design has numeric issues. Some design variable values are causing the Objective Value to be infinite. See Help "Objective Value is Infinity" button in Alerts for more information.'));
      return obj;
    }

//    console.log('Before Search_1: obj = ', obj);
    // Do the pattern search
    var delarg = shadow_store_state.model.system_controls.del;
//    console.log('In search','shadow_store=',shadow_store,'pc=',pc,'delarg=',delarg,'shadow_store_state.model.system_controls.delmin=',shadow_store_state.model.system_controls.delmin,'objmin=',objmin,'shadow_store_state.model.system_controls.maxit=',shadow_store_state.model.system_controls.maxit,'shadow_store_state.model.system_controls.tol=',shadow_store_state.model.system_controls.tol);
    var ncode_1 = patsh(shadow_store, pc, delarg, shadow_store_state.model.system_controls.delmin, objmin, shadow_store_state.model.system_controls.maxit, shadow_store_state.model.system_controls.tol, merit);

    // Expand PC back into store change actions
    var kd = 0;
    var p = [];
    for (let i = 0; i < shadow_store_state.model.symbol_table.length; i++) {
      element = shadow_store_state.model.symbol_table[i];
      if (element.type === "equationset" && element.input) { // Only Independent Variable, skip Dependent and Calc Input
        if (!(element.lmin & FIXED)) { // Only Free
            p.push(pc[kd++]);
        } else {
            p.push(element.value);
        }
      }
    }
    var ncode = ncode_1;
    if (store_state.model.type.startsWith('Spring/') &&
        store_state.model.system_controls.enable_auto_std_size && !merit) {
      shadow_store.dispatch(enableDispatcher());
      shadow_store.dispatch(changeInputSymbolValues(p));
      const baseline = shadow_store.getState();
      const sizes = getStandardWireDiameterCandidates(baseline.model);

      if (sizes.length > 0) {
        const baselineClone = JSON.parse(JSON.stringify(baseline));
        let bestObjective = Infinity;
        let bestDiameter = -Infinity;
        ncode += ' Wire_Dia set to Non-Standard Size';

        for (const diameter of sizes) {
          shadow_store.dispatch(inject(baselineClone));
          shadow_store.dispatch(enableDispatcher());
          shadow_store.dispatch(changeSymbolValue('Wire_Dia', diameter));
          shadow_store.dispatch(setSymbolFlag('Wire_Dia', MIN, FIXED));
          shadow_store.dispatch(setSymbolFlag('Wire_Dia', MAX, FIXED));
          const trial = shadow_store.getState().model;
          const inputs = trial.symbol_table.filter((symbol) => symbol.type === 'equationset' && symbol.input);
          const controls = trial.system_controls;
          let trialValues = inputs.map((symbol) => symbol.value);
          let objective = trial.result.objective_value;
          let termination = ncode_1;

          if (objective > controls.objmin) {
            const freeValues = inputs.filter((symbol) => !(symbol.lmin & FIXED)).map((symbol) => symbol.value);
            if (freeValues.length === 0) continue;

            shadow_store.dispatch(enableDispatcher(false));
            termination = patsh(shadow_store, freeValues, controls.del, controls.delmin, objmin, controls.maxit, controls.tol);
            let freeIndex = 0;
            trialValues = inputs.map((symbol) => symbol.lmin & FIXED ? symbol.value : freeValues[freeIndex++]);
            shadow_store.dispatch(enableDispatcher());
            shadow_store.dispatch(changeInputSymbolValues(trialValues));
            objective = shadow_store.getState().model.result.objective_value;
          }

          if (objective <= controls.objmin &&
              (objective < bestObjective || (objective === bestObjective && diameter > bestDiameter))) {
            bestObjective = objective;
            bestDiameter = diameter;
            p = trialValues;
            ncode = termination + ' Wire_Dia set to Standard Size ' + diameter;
          }
        }
      }
    }

    store.dispatch(changeInputSymbolValues(p, merit));
    store.dispatch(changeResultSearchCompleted(true));
    store.dispatch(changeResultTerminationCondition(ncode));

    store_state = store.getState();
    var obj = store_state.model.result.objective_value;
//    console.log('Exiting search p=',p,'ncode=',ncode,'obj=',obj);
    return obj;
}
