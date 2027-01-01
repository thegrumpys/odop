# Select Size and Select Catalog

This entry covers ODOP:Spring selection from tables of standard sizes and 
selection of similar entries in spring catalogs. 

### On this page:   
 - [Selecting a Standard Size](selectSizeCatalog.html#stdSize)  
 - [Selecting a Standard Wire Size in Calculator View](selectSizeCatalog.html#calcView)  
 - [Feasibility colors of standard sizes](selectSizeCatalog.html#sizeColors)
 - [Selecting Entries From the Built-in Spring Catalogs](selectSizeCatalog.html#catalogs)  
 
___

<a id="stdSize"></a>  
___

## Selecting a Standard Size in Advanced View or Calculator View

The **Action : Select Size...** menu item is available in both Advanced View and Calculator View. 
Use **Select size type** to choose an Independent Variable with a standard-size table. 
ODOP:Spring provides standard sizes for `Wire_Dia` and `OD_Free` (outside diameter in the no load condition).  

The **Select size from {_table name_}** label above the second dropdown identifies the active standard-size table by filename. 
The dropdown lists the table entries in increasing order of size. 
If the current value is a non-standard size, 
ODOP includes the current value with a **Non-std** label.

For example, the US Compression Startup design uses MUSIC_WIRE and the `wire_dia_us_mw.json` table for `Wire_Dia`.
The wire diameter table in use depends on the selected material and the design's unit system. 
The corresponding metric music wire table is `wire_dia_metric_mw.json`.  
Selecting `OD_Free` changes the displayed table name to `od_free_us.json` and lists standard outside diameters.

**Action Select Size dialog showing the wire diameter table name and feasibility color coded size choices** 
![Action Select Size dialog showing the wire diameter table name and feasibility color coded size choices](/docs/Help/img/SelectSizeColoredUS.png "Select Size dialog for a US Compression spring")

Highlight a size and click **Select** to establish that value for the designated 
Independent Variable and put it in Fixed status. 
Use Search to adjust the other Free Independent Variables to satisfy the current constraints. 
Auto Search may initiate this adjustment automatically when a changed size makes the design infeasible. 
To let ODOP attempt standard sizes automatically during Search or Seek while keeping the variable Free, 
use the [Auto Standard](/docs/Help/autoFixSearchStdSize.html#AutoStdSize) control in the Alerts row.  

___

<a id="sizeColors"></a>
___

## Feasibility colors of standard sizes

When ODOP prepares a standard-size dropdown, it evaluates the listed sizes using independent trial Searches. 
Each trial starts from a copy of the design at the time the list is prepared. ODOP temporarily fixes the candidate size 
and lets Search adjust the remaining Free variables while respecting the existing Fixes and constraints. 
A spinner is displayed while these calculations are in progress.  

The dropdown entries and the displayed selected size use the resulting Objective Value to determine their text color. 
The colors follow the pattern established in: 
[Feasibility Status Indicator](/docs/Help/feasibilityIndicator.html). 

These colors describe the prospective results of Search with each candidate size held Fixed. 
Preparing the lists leaves the actual design unchanged. 
Applying a size establishes that size in the design; 
run Search as needed to obtain corresponding values for the other Free variables. 
The other variable values from the preview Searches are temporary. 

Colors are calculated when the **Action : Select Size...** dialog opens, 
when **Select std size from {_table name_}** is chosen in the Calculator dialog, 
or when the Calculator dialog is reopened with standard-size selection already active. 
The colors remain as calculated while the list is displayed. 
Reopen the dialog to evaluate sizes against an updated design.  

___

<a id="calcView"></a>  
___

## Selecting a Standard Wire Size in Calculator View

When specifying `Wire_Dia` with a standard material in ODOP:Spring's Calculator View, 
click the `Wire_Dia` value field to open the **Edit Independent Variable Wire_Dia** dialog. 
Two radio buttons above the Independent Variable header allow you to choose the input method. 

- **Enter non-std value** enables ordinary numeric entry. 
- **Select std size from {_table name_}** identifies the current standard wire size table by filename 
and displays its size dropdown in the Value field. 
  The filename may wrap onto a second line when space is limited.  

**Calculator Wire_Dia dialog with the Enter non-std value option selected. 
The standard table name appears in the other radio button label.** 
![Calculator Wire_Dia standard size selection dialog](/docs/Help/img/CalculatorWireDiaNonStandardUS.png "Entering an arbitrary wire diameter in Calculator View")

Choose **Select std size from wire_dia_us_mw.json** when using the US music wire table, for example. 
Click the Value dropdown to display the standard sizes with their [feasibility colors](selectSizeCatalog.html#sizeColors). 
The active table name changes with `Material_Type` and the design units.  

**Calculator Wire_Dia dialog with the Select std size from {_table name_} radio button selected. 
Illustrates the feasibility-colored wire diameter dropdown expanded.** 
![Calculator Wire_Dia dialog standard size selection with the Select std size radio button selected](/docs/Help/img/CalculatorWireDiaStandardUS.png "Selecting a standard wire diameter in Calculator View")

Selecting a size in this dialog changes the wire diameter directly. 
With Auto Fix enabled, the new value is placed in Fixed status. 
You can also use the Fix checkbox yourself before running Search to adjust the other Free variables. 
Close the dialog when finished.   

___

<a id="catalogs"></a>  
___

## Selecting Entries From the Built-in Spring Catalogs

 The **Action : Select Catalog** menu item searches a catalog for 
 designs that are similar to the current design point. 
 Catalog entries that are more than a factor of two different from any 
 of the current independent variables are not considered. 
 Catalog entries within the considered range are analyzed and ranked by objective function value. 
 The four catalog entries with the lowest objective function values are presented to
 the designer for selection. 
 If a catalog entry is selected by the user, 
 the corresponding Independent Variable and Calculation Input values are imposed.
 The program returns to the main page so that performance of the design selected
 from the catalog may be evaluated in the context of the original constraints.

By ranking the catalog entries based on Objective Value, 
ODOP:Spring chooses from the catalog based on how well the stock spring designs 
meet the user's objectives (as expressed by Fixes and constraints) 
as opposed to simply choosing designs that are physically similar to the target design. 

 The default stock spring catalogs supplied with ODOP:Spring include:   
*  MS24585 Spring, Helical, Compression:  For Loads Below 20 Pounds &nbsp; (SAE-AS24585)   
*  MS24586 Spring, Helical, Extension: &nbsp; For Loads Below 20 Pounds &nbsp; (SAE-AS24586)   

The individual catalogs are:   
 
 Name | &nbsp; | Description
--- | --- | ---
generic\_compression\_catalog  | &nbsp; | compression spring catalog 
MS24585\_(SAE-AS24585)\_c\_stl | &nbsp; | Military Standard, Compression, Steel 
MS24585\_(SAE-AS24585)\_c\_ss  | &nbsp; | Military Standard, Compression, Stainless Steel 
&nbsp;                         | &nbsp; | &nbsp; 
generic\_extension\_catalog    | &nbsp; | extension spring catalog 
MS24586\_(SAE-AS24586)\_e\_stl | &nbsp; | Military Standard, Extension, Steel 
MS24586\_(SAE-AS24586)\_e\_ss  | &nbsp; | Military Standard, Extension, Stainless Steel 
 
&nbsp;

 Note that it may be desirable to save (**File : Save**, **File : Save As** or **File : Export**) 
 the current  design before selecting a new standard size or catalog item. 
 
 See also: 
 
 * [Spring Design Topics](/docs/Help/SpringDesign/index.html)   
 * [Menu Action : Select Size...](/docs/Help/menus.html#ActionSelectSize)   
 * [Menu Action : Select Catalog...](/docs/Help/menus.html#ActionSelectCatalog)   
 * [Extension spring catalog lookup](/docs/Help/htt.html#e_springCatLookup)   
 * [Help](/docs/Help/index.html)   

 