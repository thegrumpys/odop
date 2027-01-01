# Auto Fix, Auto Search, Auto Standard

This topic covers the ODOP Auto Fix, Auto Search, 
and Auto Standard features.  

### On this page:  
 - [Auto Fix](autoFixSearchStdSize.html#autoFix)  
 - [Auto Search](autoFixSearchStdSize.html#autoSearch)  
 - [Auto Standard](autoFixSearchStdSize.html#AutoStdSize)  


___

<a id="autoFix"></a>  
___

## Auto Fix Feature   
(a.k.a. AutoFix, Auto-Fix)  

When enabled, the [Auto Fix](/docs/Help/terminology.html#autoFix) feature 
automatically sets Fixed status on independent variables modified by the user. 
It is enabled by default. 

Auto Fix applies only to future changes.
It does not affect any existing variables in Fixed status.

Auto Fix may be enabled or disabled by: 
 -  a check box on the main pages (Advanced and Calculator Views) to the right of the Alerts feature.   
 **or** 
 - the preference value "enable_auto_fix", accessed through the **File : Preferences...** menu. 
In order to disable Auto Fix, set the value of "enable_auto_fix" to 0. 

The Auto Fix feature is helpful in that it eliminates the surprise experienced by new users 
when Search modifies a value that they thought they had established. 
The downside of Auto Fix is that tends to create over-specified [design situations](/docs/Help/designSituations.html) 
which can be difficult to recognize. 
Specifically, the [Auto Fix](/docs/Help/terminology.html#autoFix) feature may contribute to unintentionally 
placing [Independent Variables](/docs/Help/terminology.html#independentVar) in [Fixed](/docs/Help/terminology.html#fix) status.

See Also:
 - [Terminology AutoFix](/docs/Help/terminology.html#autoFix)  
 - [Terminology Fix & Free](/docs/Help/terminology.html#fix)  
 - [Terminology Independent Variables](/docs/Help/terminology.html#independentVar)  
 - [Design Situations](/docs/Help/designSituations.html)  

___

<a id="autoSearch"></a>  
___

## Auto Search Feature   
 (a.k.a. AutoSearch, Auto-Search)  

When enabled, the Auto Search feature automatically triggers a [Search](/docs/Help/terminology.html#search) 
operation after user input. 
It is enabled by default.  

When Auto Search is enabled, 
a Search is automatically triggered when the the user changes a value, the current design is not feasible and the user: 
 - pushes the "Enter" key <br/> **or** 
 - pushes the "Tab" key <br/> **or** 
 - clicks out of the field containing the changed value  
 
When Auto Search is not enabled, 
the Search feature executes only when a **Search** (solve) button is pushed or the **Action : Search** (solve) menu entry is invoked.

Auto Search may be enabled or disabled by: 
 -  a check box on the main pages (Advanced and Calculator Views) to the right of the Alerts feature.  
 **or** 
 - the preference value "enable_auto_search", accessed through the **File : Preferences...** menu. 
In order to disable Auto Search, set the value of "enable_auto_search" to 0.

While similar to the familiar default recalc behavior of a spreadsheet, 
the operation of Auto Search can be a source of user surprise. 
Specifically, if the user delays moving the input cursor after entering a changed value, 
the corresponding delay in update of Search results (Message field and Multi-color Feasibility Indicator) may be unexpected.
 
 
See Also:
 - [Terminology Search](/docs/Help/terminology.html#search)  
 - [Search](/docs/Help/search.html)
 
___

<a id="AutoStdSize"></a>  
___

## Auto Standard Feature   
 (a.k.a. AutoStandard, AutoStandardSize, AutoSize, AutoStdSize, Auto-Standard-Size, Auto-Std-Size)  

When enabled for a specific Variable, 
Auto Standard automatically attempts to replace a feasible Search result with
a feasible design using a standard size. 
 - Searches without a feasible outcome will not get a standard size. 
 - Variables in Fixed status will not get a standard size. 
 - Variables that get a standard size will be left in Free status. 
 - The variable selected for standard size treatment must have an associated standard size table. 
For example, in coil spring design, custom materials (Prop_Calc_Method = 2 or 3) do not have a standard size table 
and will not get a standard size. 
 - It is possible for the search to produce a feasible result with a non-standard size 
 where the adjacent standard sizes are not feasible.  In this case, the result will not get a standard size.  

### Enabling Auto Standard

The **Auto Standard** control appears in the Alerts row in both Advanced View and Calculator View 
when the design type provides one or more standard-size tables. 
For spring designs, `Wire_Dia` is the primary setting.  

- Click the variable checkbox to enable or disable automatic sizing for that variable. 
- If standard size tables are available for multiple variables, 
  use the dropdown arrow to open the list of standard-size variables. 
  For example, in coil spring design, 
  the dropdown provides independent checkboxes for `Wire_Dia` and `OD_Free` (outside diameter). 
- Check either variable or both. 
  An unavailable standard-size table disables its checkbox. 
  A design type without standard-size tables, such as Piston-Cylinder or Solid, 
  omits the Auto Standard control.  

**Auto Standard dropdown showing `Wire_Dia` and `OD_Free` checkboxes in the Alerts row** 
![Auto Standard dropdown showing the Wire_Dia and OD_Free checkboxes in the Alerts row](/docs/Help/img/AutoStandardDropdownUS.png "Auto Standard controls for a US Compression spring")  

Each checkbox setting is saved with its variable in the design and defaults to off in a new design. 
A Fixed variable keeps its checkbox setting for when it becomes Free again.  

Enabling a checkbox applies to future Search and Seek operations. 
When multiple Auto Standard variables are enabled and Free, 
ODOP tries combinations of nearby standard sizes and keeps the original feasible result if none of those combinations is feasible.  

The ODOP Seek feature also tries nearby standard sizes after its continuous optimization. 
It ranks feasible standard-size results by the Seek target and can keep a better feasible standard-size result.  
 
See Also: 
 - [Selecting sizes and interpreting their feasibility colors in both views](/docs/Help/SpringDesign/selectSizeCatalog.html#stdSize)
 - [Action : Select Size menu](/docs/Help/menus.html#ActionSelectSize)  
 - [Prop_Calc_Method](/docs/Help/SpringDesign/advancedSpringOperations.html#Prop_Calc_Method)  
 - [Terminology Independent Variables](/docs/Help/terminology.html#independentVar)  
 - [Terminology Search](/docs/Help/terminology.html#search)  
 - [Search](/docs/Help/search.html)  
 
 
___

&nbsp;
 
[Help](/docs/Help/index.html) 

&nbsp;
 
 