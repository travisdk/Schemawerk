namespace Shop.Domain.Entities;

public class Customer : Entity<CustomerId>
{
    public string Name { get; set; } = "";
}
