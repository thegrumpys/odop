import { MIN, MAX, CONSTRAINED, FIXED } from '../actionTypes';
import { inject, changeInputSymbolValues, changeResultTerminationCondition, changeResultSearchCompleted } from '../actions';
import { patsh } from './patsh';
import { shadow_store } from '../store';
import { getDiscreteSizeSymbols } from '../../designtypes/size';
import { postSearch } from './postSearch';

// Search
export function search(store, objmin, merit, { applyStandardSizes = true, includeNeighborhood = true } = {}) {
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
    let evaluation;
    if (applyStandardSizes && !merit && getDiscreteSizeSymbols(store_state.model.symbol_table).some((symbol) => !(symbol.lmin & FIXED))) {
      const result = postSearch(shadow_store, p, objmin, ncode, undefined, { includeNeighborhood });
      p = result.values;
      evaluation = result.evaluation;
      ncode = result.sizeMessage ? result.termination + ' ' + result.sizeMessage : result.termination;
    }

    store.dispatch(changeInputSymbolValues(p, merit));
    store.dispatch(changeResultSearchCompleted(true, evaluation));
    store.dispatch(changeResultTerminationCondition(ncode));

    store_state = store.getState();
    var obj = store_state.model.result.objective_value;
//    console.log('Exiting search p=',p,'ncode=',ncode,'obj=',obj);
    return obj;
}
