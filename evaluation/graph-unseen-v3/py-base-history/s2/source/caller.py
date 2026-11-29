from facade import Root
class Request(Root):
    def run(self):
        return self.lookup()
