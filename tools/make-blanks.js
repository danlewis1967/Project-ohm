/* Makes the blank fillable PDFs in forms/. Run: node tools/make-blanks.js */
const fs=require('fs'),path=require('path');
const PDFLib=require('pdf-lib');
const {FORMS}=require('../js/forms.js');const P=require('../js/pdf.js');
global.self=undefined;
const ver=(fs.readFileSync(path.join(__dirname,'../version.js'),'utf8').match(/APP_VERSION='([^']+)'/)||[])[1];
const name=(fs.readFileSync(path.join(__dirname,'../version.js'),'utf8').match(/APP_NAME='([^']+)'/)||[])[1];
(async()=>{for(const id of Object.keys(FORMS)){
  const bytes=await P.build({PDFLib,formId:id,blank:true,version:ver,appName:name});
  const out=path.join(__dirname,'../forms','Blank-'+FORMS[id].short.replace(/\s+/g,'-')+'.pdf');
  fs.writeFileSync(out,bytes);console.log('wrote',out,bytes.length);
}})();
