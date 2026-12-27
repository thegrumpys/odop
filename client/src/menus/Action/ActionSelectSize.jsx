import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button, Modal, NavDropdown, Form } from 'react-bootstrap';
import { changeSymbolValue, fixSymbolValue, saveAutoSave, changeResultTerminationCondition, search } from '../../store/actions';
import { logUsage } from '../../logUsage';
import { FIXED } from '../../store/actionTypes';
import { logValue } from '../../logUsage';
import store from "../../store/store";
import { runWithSpinner } from "../../components/Spinner";
import { getSizeTypes, getSizeSelection } from '../../designtypes/size';

export default function ActionSelectSize() {
  //  console.log('ActionSelectSize - Mounting...');

  const model = useSelector((state) => state.model);
  const [show, setShow] = useState(false);
  const [type, setType] = useState(undefined);
  const [sizeLists, setSizeLists] = useState(new Map());
  const [size, setSize] = useState(undefined);
  const dispatch = useDispatch();

  const availableTypes = getSizeTypes(model);
  const { entries: sizes = [], tableName, colors } = sizeLists.get(type) ?? {};
  const selected = sizes.find(([value]) => value === size);

  const selectType = (localType, lists) => {
    const entries = lists.get(localType)?.entries ?? [];
    const selected = entries.find((entry) => entry[2]) ?? entries[0];
    setType(localType);
    setSize(selected?.[0]);
  }

  const toggle = async () => {
    const state = store.getState();
    const localTypes = getSizeTypes(state.model);
    if (localTypes.length === 0) return;
    const lists = await runWithSpinner(() => new Map(localTypes.map((name) => [name, getSizeSelection(state, name)])));
    setSizeLists(lists);
    selectType(localTypes[0], lists);
    setShow(true);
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
    if (!selected) return;
    setShow(!show);
    logUsage('event', 'ActionSelectSize', { event_label: type + ' ' + size });
    // Do select size entry
    dispatch(saveAutoSave());
    // An explicit Action : Select Size fixes the selected variable.
    const found = model.symbol_table.find((element) => element.name === type);
    if (!(found.lmin & FIXED)) {
      dispatch(fixSymbolValue(type));
      logValue(type, 'AUTOFIXED', 'FixedFlag', false);
    }
    dispatch(changeSymbolValue(type, size));
    logValue(type, size);
    dispatch(changeResultTerminationCondition('The value of ' + type + ' has been automatically fixed.'));
    const valueChanged = !selected[2];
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
            {[...sizeLists.keys()].map((element, index) =>
              <option key={index} value={element}>{element}</option>
            )}
          </Form.Select>
          <br />
          <Form.Label htmlFor="sizeEntrySelect">Select size from <span id="sizeTableName" className="text-muted">{tableName ?? 'Unavailable'}</span>:</Form.Label>
          <Form.Select className="standard-size-select" id="sizeEntrySelect" onChange={onSelectSizeEntry} value={size} style={{ color: colors?.get(size) }}>
            {sizes.map(([value, label], index) => (
              <option key={index} value={value} style={{ color: colors?.get(value) }}>{label}</option>
            ))}
          </Form.Select>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={onSelect} disabled={!selected}>Select</Button>
        </Modal.Footer>
      </Modal>}
    </>
  );
}
