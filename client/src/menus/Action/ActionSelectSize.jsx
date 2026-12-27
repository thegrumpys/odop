import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button, Modal, NavDropdown, Form } from 'react-bootstrap';
import { changeSymbolValue, fixSymbolValue, saveAutoSave, changeResultTerminationCondition, search } from '../../store/actions';
import { logUsage } from '../../logUsage';
import { FIXED } from '../../store/actionTypes';
import { logValue } from '../../logUsage';
import store from "../../store/store";
import { displaySpinner } from "../../components/Spinner";

export default function ActionSelectSize() {
  //  console.log('ActionSelectSize - Mounting...');

  const model_type = useSelector((state) => state.model.type);
  const model_symbol_table = useSelector((state) => state.model.symbol_table);
  const model_enable_auto_fix = useSelector((state) => state.model.system_controls);
  const [show, setShow] = useState(false);
  const [types, setTypes] = useState([]);
  const [type, setType] = useState(undefined);
  const [sizeLists, setSizeLists] = useState(new Map());
  const [size, setSize] = useState(undefined);
  const [initialValues, setInitialValues] = useState(false);
  const dispatch = useDispatch();

  const { getSizeTypes, getSizeEntries, getSizeColors, getSizeTableName } = require('../../designtypes/' + model_type + '/size.js');
  const availableTypes = getSizeTypes(model_symbol_table);
  const { entries: sizes = [], tableName } = sizeLists.get(type) ?? {};
  const selectedColor = sizes.find((entry) => entry.value === size)?.color;

  const selectType = (localType, lists) => {
    const entries = lists.get(localType)?.entries ?? [];
    const selected = entries.find((entry) => entry.selected);
    setType(localType);
    setSize(selected?.value ?? 0);
  }

  const toggle = async () => {
    const state = store.getState();
    displaySpinner(true);
    // Yield so the spinner can paint before the synchronous searches begin.
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const symbols = state.model.symbol_table;
      const localTypes = getSizeTypes(symbols);
      const lists = new Map();
      for (const localType of localTypes) {
        const entries = getSizeEntries(localType, symbols);
        const colors = getSizeColors(state, localType, entries);
        lists.set(localType, {
          entries: entries.map(([value, label, selected]) => ({
            value, label, selected, color: colors.get(value)
          })),
          tableName: getSizeTableName?.(localType, symbols)
        });
      }
      setInitialValues(localTypes.map((localType) => {
        const element = symbols.find((entry) => entry.name === localType);
        return { type: element.name, size: element.value, element };
      }));
      setTypes(localTypes);
      setSizeLists(lists);
      selectType(localTypes[0], lists);
      setShow(true);
    } finally {
      displaySpinner(false);
    }
  }

  const onSelectSizeType = (event) => {
    selectType(event.target.value, sizeLists);
  }

  const onSelectSizeEntry = (event) => {
    //      console.log('ActionSelectSizeEntry.onSelectSizeEntry event.target.value=',event.target.value);
    setSize(parseFloat(event.target.value));
  }

  const onSelect = () => {
//    console.log('In ActionSelectSize.onSelect');
    setShow(!show);
    logUsage('event', 'ActionSelectSize', { event_label: type + ' ' + size });
    // Do select size entry
    dispatch(saveAutoSave());
    var auto_fixed = false; // Needed because changeSymbolValue resets the termination condition message
    if (model_enable_auto_fix) {
      auto_fixed = true;
      var found = model_symbol_table.find((element) => element.name === type);
      //            console.log('ActionSelectSize.onSelect found=',found);
      if (!(found.lmin & FIXED)) {
        dispatch(fixSymbolValue(type));
        logValue(type, 'AUTOFIXED', 'FixedFlag', false);
      }
    }
    dispatch(changeSymbolValue(type, size));
    logValue(type, size);
    if (auto_fixed) {
      dispatch(changeResultTerminationCondition('The value of ' + type + ' has been automatically fixed.'));
    }
    var valueChanged = false;
    initialValues.forEach((initialValue) => {
      if (initialValue.type === type && initialValue.size !== size) {
        valueChanged = true;
      }
    });
    var state = store.getState();
//    console.log('In ActionSelectSize.onSelect','state.model.system_controls.enable_auto_search=', state.model.system_controls.enable_auto_search,'valueChanged=',valueChanged,'objective_value >= objmin=',state.model.result.objective_value>= state.model.system_controls.objmin);
    if (state.model.system_controls.enable_auto_search && valueChanged && state.model.result.objective_value >= state.model.system_controls.objmin) {
      dispatch(search('Auto'));
    }
  }

  const onCancel = () => {
    //        console.log('ActionSelectSize.onCancel');
    setShow(!show);
  }

  return (
    <>
      <NavDropdown.Item onClick={toggle} disabled={availableTypes.length === 0}>
        Select Size&hellip;
      </NavDropdown.Item>
      {show && <Modal show={show} onHide={onCancel}>
        <Modal.Header closeButton>
          <Modal.Title>
            <img src="favicon.ico" alt="Open Design Optimization Platform (ODOP) icon" /> &nbsp; Action : Select Size
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Label htmlFor="sizeTypeSelect">Select size type:</Form.Label>
          <Form.Select id="sizeTypeSelect" onChange={onSelectSizeType} value={type}>
            {types.map((element, index) =>
              <option key={index} value={element}>{element}</option>
            )}
          </Form.Select>
          <br />
          <Form.Label htmlFor="sizeEntrySelect">Select size from <span id="sizeTableName" className="text-muted">{tableName ?? 'Unavailable'}</span>:</Form.Label>
          <Form.Select className="standard-size-select" id="sizeEntrySelect" onChange={onSelectSizeEntry} value={size} style={{ color: selectedColor }}>
            {sizes.map((element, index) => (
              <option key={index} value={element.value} style={{ color: element.color }}>{element.label}</option>
            ))}
          </Form.Select>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={onSelect}>Select</Button>
        </Modal.Footer>
      </Modal>}
    </>
  );
}
