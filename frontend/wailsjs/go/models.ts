export namespace main {
	
	export class BankRow {
	    Key: string;
	    Answer: string;
	    Verified: boolean;
	    Text: string;
	    QType: string;
	    OptionsMap: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new BankRow(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.Key = source["Key"];
	        this.Answer = source["Answer"];
	        this.Verified = source["Verified"];
	        this.Text = source["Text"];
	        this.QType = source["QType"];
	        this.OptionsMap = source["OptionsMap"];
	    }
	}
	export class Config {
	    name: string;
	    employee_id: string;
	    department: string;
	    api_key: string;
	    base_url: string;
	    model: string;
	    proxy_url: string;
	    vote_rounds: number;
	    loop_count: number;
	    request_delay: number;
	    target_score: number;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.employee_id = source["employee_id"];
	        this.department = source["department"];
	        this.api_key = source["api_key"];
	        this.base_url = source["base_url"];
	        this.model = source["model"];
	        this.proxy_url = source["proxy_url"];
	        this.vote_rounds = source["vote_rounds"];
	        this.loop_count = source["loop_count"];
	        this.request_delay = source["request_delay"];
	        this.target_score = source["target_score"];
	    }
	}

}

