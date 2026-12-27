import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button, Modal, NavDropdown, Form, Table } from 'react-bootstrap';
import { load, changeName, deleteAutoSave } from '../../store/actions';
import { executeStopOnLoad } from '../../store/actions';
import { displayMessage } from '../../components/Message';
import { runWithSpinner } from '../../components/Spinner';
import { logUsage } from '../../logUsage';
import { basename } from 'path-browserify';

export default function FileImport() {
//  console.log('FileImport - Mounting...');
  const [show, setShow] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const dispatch = useDispatch();
  const model_type = useSelector((state) => state.model.type);
  const stopOnFileLoad = useSelector((state) => state.executePanelSlice.stopOnFileLoad);

  const toggle = () => {
//    console.log('FileImport.toggle');
    setShow(!show);
  }

  // On file select (from the pop up)
  const onFileChange = (event) => {
//    console.log('FileImport.onFileChange event.target.value=',event.target.value,'event.target.files[0].name=',event.target.files[0].name);
    setSelectedFile(event.target.files[0]);
  };

  // On file upload (click the upload button)
  const onFileImport = async () => {
//    console.log('FileImport.onFileImport');
    setShow(!show);
    try {
      await runWithSpinner(async () => {
        const contents = await new Promise((resolve, reject) => {
          const fileReader = new FileReader();
          fileReader.onload = () => resolve(fileReader.result);
          fileReader.onerror = () => reject(fileReader.error);
          fileReader.onabort = () => reject(new Error('File read canceled'));
          fileReader.readAsText(selectedFile);
        });
        var design = JSON.parse(contents);
        var filename = basename(selectedFile.name, '.json');
        var { migrate } = require('../../designtypes/' + design.type + '/migrate.js');
        var migrated_design = migrate(design);
        if (migrated_design.jsontype === "ODOP") {
          if (stopOnFileLoad || migrated_design.type !== model_type) dispatch(executeStopOnLoad());
          dispatch(load(migrated_design));
          dispatch(changeName(filename));
          dispatch(deleteAutoSave());
          logUsage('event', 'FileImport', { event_label: migrated_design.type + ' ' + filename });
        } else {
          displayMessage('Invalid JSON type, function ignored');
        }
      }, { yieldToBrowser: false });
    } catch (error) {
      displayMessage('Read of Import File failed with message: \'' + error.message + '\'');
      setSelectedFile(null);
    }
  }

  const onCancel = () => {
//    console.log('FileImport.onCancel');
    setShow(!show);
  }

  return (
    <>
      <NavDropdown.Item onClick={toggle}>
        Import&hellip;
      </NavDropdown.Item>
      {show && <Modal show={show} onHide={onCancel}>
        <Modal.Header closeButton>
          <Modal.Title>
            <img src="favicon.ico" alt="Open Design Optimization Platform (ODOP) icon" /> &nbsp; File : Import
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Table>
            <tbody>
              <tr>
                <td>
                  <Form.Group>
                    <Form.Control type="file" accept=".json" onChange={onFileChange}/>
                  </Form.Group>
                </td>
              </tr>
             <tr>
                <td className='pt-2 text-center'>
                  {selectedFile === null ?'' : "Click or select Import button to import: " + selectedFile.name}
                </td>
              </tr>
            </tbody>
          </Table>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>{' '}
          <Button variant="primary" onClick={onFileImport} disabled={selectedFile == null}>Import</Button>
        </Modal.Footer>
      </Modal>}
    </>
  );
}
