export class BokehScriptFactory {

  // Example: "http://localhost:5006" (bokeh server)
  bokehHost: string;

  // Example: "/casm/enum/configurations/"
  bokehAppPath: string;

  // Example: "http://localhost:5006/casm/enum/configurations/"
  bokehAppUrl: string;

  // Example: {"proj_id": "MgCd", "enum_id": "occ_by_supercell.1"}
  bokehAppParams: Record<string, string>;

  // Example: "bokeh-script-position"
  bokehScriptPositionId: string;

  // Example: "http://localhost:5006/casm/enum/configurations/?proj_id=MgCd&enum_id=occ_by_supercell.1"
  bokehAbsoluteUrl: string;

  // Example: "http://localhost:5006/autoload.js?" +
  // "bokeh-autoload-element=bokeh-script-position" +
  // "&bokeh-app-path=/casm/enum/configurations/" +
  // "&bokeh-absolute-url=http://localhost:5006/casm/enum/configurations/?proj_id=MgCd&enum_id=occ_by_supercell.1"
  bokehScriptUrl: string;

  constructor(bokehHost: string, bokehAppPath: string, bokehAppParams: any, bokehScriptPositionId: string) {
    this.bokehHost = bokehHost;
    this.bokehAppPath = bokehAppPath;
    this.bokehAppParams = bokehAppParams;
    this.bokehScriptPositionId = bokehScriptPositionId;

    // get path without the trailing slash:
    let bokehAppPathNoTrailingSlash = this.bokehAppPath;
    if (bokehAppPathNoTrailingSlash.endsWith("/")) {
      bokehAppPathNoTrailingSlash = bokehAppPathNoTrailingSlash.slice(0, -1);
    }

    this.bokehAppUrl = bokehHost + bokehAppPathNoTrailingSlash + "/";
    console.log("bokehAppUrl: ", this.bokehAppUrl);

    this.bokehAbsoluteUrl = bokehHost + bokehAppPathNoTrailingSlash;
    // Object.keys(absoluteUrlParams).forEach(
    //   key => _bokehAbsoluteUrl.searchParams.append(key, absoluteUrlParams[key]));
    // this.bokehAbsoluteUrl = _bokehAbsoluteUrl.toString();
    console.log("bokehAbsoluteUrl: ", this.bokehAbsoluteUrl);

    const _autoloadUrl = new URL("autoload.js", this.bokehAppUrl);
    console.log("autoloadUrl: ", _autoloadUrl.toString());

    const scriptUrlParams: any = {
      "bokeh-autoload-element": this.bokehScriptPositionId,
      "bokeh-app-path": bokehAppPathNoTrailingSlash,
      "bokeh-absolute-url": this.bokehAbsoluteUrl,
    }
    console.log("scriptUrlParams: ", scriptUrlParams);

    // const _bokehScriptUrl: URL = _autoloadUrl;
    // Object.keys(scriptUrlParams).forEach(
    //   key => _bokehScriptUrl.searchParams.append(key, scriptUrlParams[key]));
    // this.bokehScriptUrl = _bokehScriptUrl.toString();

    // this.bokehScriptUrl = _autoloadUrl.toString() +
    //   '?' + "bokeh-autoload-element" + "=" + scriptUrlParams["bokeh-autoload-element"] +
    //   '&' + "bokeh-app-path" + "=" + scriptUrlParams["bokeh-app-path"] +
    //   '&' + "bokeh-absolute-url" + "=" + scriptUrlParams["bokeh-absolute-url"];

    this.bokehScriptUrl = _autoloadUrl.toString();
    let index: number = 0;
    for (const key in scriptUrlParams) {
      if (index === 0) {
        this.bokehScriptUrl += '?' + key + '=' + scriptUrlParams[key];
      } else {
        this.bokehScriptUrl += '&' + key + '=' + scriptUrlParams[key];
      }
      index++;
    }
    for (const key in this.bokehAppParams) {
      if (index === 0) {
        this.bokehScriptUrl += '&' + key + '=' + this.bokehAppParams[key];
      } else {
        this.bokehScriptUrl += '&' + key + '=' + this.bokehAppParams[key];
      }
      index++;
    }
    console.log("bokehScriptUrl: ", this.bokehScriptUrl);
  }

  make(scriptId: string) {
    const xhr = new XMLHttpRequest();
    xhr.responseType = 'blob';
    xhr.open('GET', this.bokehScriptUrl, true);
    xhr.withCredentials = false;
    const bokehScriptPositionId = this.bokehScriptPositionId;
    xhr.onload = function (event) {
      console.log("factory onload - begin");
      const target = event.target as XMLHttpRequest;
      if (target) {
        console.log("factory target");
        const script = document.createElement('script');
        const src = URL.createObjectURL(target.response);
        script.src = src;
        script.id = scriptId;

        const posElement = document.getElementById(bokehScriptPositionId);
        if (posElement) {
          console.log("Trigger: factory append script - existing pos element");
          const scriptElement = document.getElementById(scriptId);
          if (!scriptElement) {
            console.log("Trigger: factory append script - no existing script element");
            console.log(script);
            posElement.appendChild(script);
          }
        } else {
          console.log("Trigger: factory append script - no existing pos element");
        }
      }
    };
    console.log("factory send");
    xhr.send();
    console.log("factory return");
    return <div id={"bokeh-app-factory-div"}/>;
  };
}

export default BokehScriptFactory;